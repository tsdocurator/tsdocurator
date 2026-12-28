/**
 * @fileoverview
 * @summary Tests of `parseDocComment`: the body, each tag syntax, code, escapes, diagnostics and ranges.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import {
  TagRegistry,
  parseDocComment,
  type IBlockTagNode,
  type TInlineNode,
  type ISourceRange,
} from '../../src/doctree/index.ts';
import { comment, parseLines, withoutRanges } from './helpers.ts';

/**
 * @summary The expected name part of a tag, with its optional type.
 */
interface IExpectedName {
  /** The text of the type expression, when the tag has one. */
  readonly type?: string;
  /** The expected name. */
  readonly name?: string;
  /** `true` when the name is in brackets. */
  readonly optional?: boolean;
  /** The expected default value. */
  readonly defaultValue?: string;
}

/**
 * @summary Returns the first block tag of a comment made from lines.
 * @param {...string} lines The lines of the comment.
 * @returns {IBlockTagNode} The first block tag.
 */
function firstBlock(...lines: string[]): IBlockTagNode {
  const block = parseLines(...lines).comment.blocks[0];
  expect(block).toBeDefined();
  return block as IBlockTagNode;
}

/**
 * @summary Returns the text of inline nodes, with code spans in backticks.
 * @param {readonly TInlineNode[]} nodes The nodes.
 * @returns {string} The text.
 */
function plain(nodes: readonly TInlineNode[]): string {
  return nodes
    .map((node) =>
      node.kind === 'text'
        ? node.text
        : node.kind === 'codeSpan'
          ? `\`${node.code}\``
          : `<${node.kind}>`,
    )
    .join('');
}

describe('the body and block tags', () => {
  it('splits the body from the block tags', () => {
    const { comment: tree, diagnostics } = parseLines(
      'Adds a value.',
      '',
      'More text.',
      '@returns Nothing.',
    );
    expect(diagnostics).toEqual([]);
    expect(plain(tree.body)).toBe('Adds a value.\n\nMore text.');
    expect(tree.blocks.map((block) => block.canonicalName)).toEqual(['returns']);
  });

  it('starts a block tag only at the start of a line', () => {
    const { comment: tree } = parseLines('Write to docs@example.com or use @param in text.');
    expect(tree.blocks).toEqual([]);
  });

  it('reads a tag on the first line of a one-line comment', () => {
    const { comment: tree } = parseDocComment('/** @public */');
    expect(tree.blocks.map((block) => block.name)).toEqual(['public']);
  });

  it('does not read tags inside a code fence', () => {
    const block = firstBlock(
      '@example',
      'Example 1: Import',
      '```ts',
      "import { x } from '@webkrnl/core';",
      '@media (min-width: 1px) {}',
      '```',
    );
    expect(block.title).toBe('Example 1: Import');
    expect(block.content).toHaveLength(1);
    expect(block.content[0]).toMatchObject({
      kind: 'codeFence',
      fenced: true,
      language: 'ts',
      code: "import { x } from '@webkrnl/core';\n@media (min-width: 1px) {}",
    });
  });

  it('keeps a decorator in an example with no fence as code', () => {
    const block = firstBlock('@example', "@logged('x')", 'class A {}');
    expect(block.content[0]).toMatchObject({
      kind: 'codeFence',
      fenced: false,
      code: "@logged('x')\nclass A {}",
    });
  });

  it('reads a JSDoc caption as the title of an example with no fence', () => {
    const block = firstBlock('@example <caption>Run it</caption>', 'run();');
    expect(block.title).toBe('Run it');
    expect(block.content[0]).toMatchObject({ code: 'run();' });
  });

  it('matches tag names with no regard to case and maps aliases', () => {
    const { comment: tree } = parseLines('@INHERITDOC', '@return {T} x', '@arg {T} y');
    expect(tree.blocks.map((block) => block.canonicalName)).toEqual([
      'inheritDoc',
      'returns',
      'param',
    ]);
  });
});

describe('tag syntaxes', () => {
  it.each([
    [
      '@param {number} [x=0] - The phase.',
      { type: 'number', name: 'x', optional: true, defaultValue: '0' },
    ],
    ['@param x - The phase.', { name: 'x', optional: false }],
    ['@param {Options} options.timeout The time.', { type: 'Options', name: 'options.timeout' }],
    ['@property {string} currency The code.', { type: 'string', name: 'currency' }],
    ['@template {object} T The item.', { type: 'object', name: 'T' }],
    ['@typeParam T - The item.', { name: 'T' }],
    ['@template T, U The items.', { name: 'T' }],
    ['@param <T> The item.', { name: 'T' }],
    ['@typedef {object} Money An amount.', { type: 'object', name: 'Money' }],
    ['@callback Compare Compares.', { name: 'Compare' }],
  ])('reads the name of %s', (line, expected) => {
    const block = firstBlock(line);
    const { type, ...name } = expected as IExpectedName;
    expect(block.type?.text).toBe(type);
    expect(block.parameter).toMatchObject(name);
  });

  it('reads the text after the name, with no TSDoc separator', () => {
    expect(plain(firstBlock('@param x - The phase.').content)).toBe('The phase.');
  });

  it('reads an optional type before text', () => {
    const block = firstBlock('@throws {TypeError} When `bar` is `null`.');
    expect(block.type?.text).toBe('TypeError');
    expect(plain(block.content)).toBe('When `bar` is `null`.');
    expect(firstBlock('@returns The value.').type).toBeUndefined();
  });

  it('does not read an inline tag as a type', () => {
    const block = firstBlock('@returns {@link Foo} or nothing.');
    expect(block.type).toBeUndefined();
    expect(block.content[0]).toMatchObject({ kind: 'inlineTag', name: 'link' });
  });

  it('reads the value of @constant and the text of @default', () => {
    expect(firstBlock('@constant {0.01234} The epsilon.').type?.text).toBe('0.01234');
    expect(plain(firstBlock("@default `'storage-cache'`").content)).toBe("`'storage-cache'`");
  });

  it('reads a reference at the start of @see', () => {
    const block = firstBlock('@see PriorityQueue#peek the method');
    expect(block.reference).toMatchObject({ path: ['PriorityQueue'], member: 'peek' });
    expect(plain(block.content)).toBe('the method');
  });

  it('reads a reference from one code span in @see, and keeps the span', () => {
    const block = firstBlock('@see `Lifecycle`');
    expect(block.reference?.path).toEqual(['Lifecycle']);
    expect(block.content[0]).toMatchObject({ kind: 'codeSpan', code: 'Lifecycle' });
  });

  it('keeps links, Markdown links and text in @see as content', () => {
    for (const line of [
      '@see {@link https://a.example A}',
      '@see [Readme](../README.md)',
      '@see "The guide"',
    ]) {
      const block = firstBlock(line);
      expect(block.reference).toBeUndefined();
      expect(block.content.length).toBeGreaterThan(0);
    }
  });
});

describe('inline content', () => {
  it('reads inline tags with references and labels', () => {
    const body = parseLines('See {@link Foo#bar(int, String) the bar} and {@linkcode Baz | baz}.')
      .comment.body;
    const tags = body.filter((node) => node.kind === 'inlineTag');
    expect(tags).toHaveLength(2);
    expect(tags[0]).toMatchObject({
      name: 'link',
      content: 'Foo#bar(int, String) the bar',
      label: 'the bar',
      reference: { path: ['Foo'], member: 'bar', parameters: ['int', 'String'] },
    });
    expect(tags[1]).toMatchObject({
      canonicalName: 'linkcode',
      label: 'baz',
      reference: { path: ['Baz'] },
    });
  });

  it('reads code spans and does not look for tags in them', () => {
    const body = parseLines('Use ``a `{@link x}` b`` here.').comment.body;
    expect(body.map((node) => node.kind)).toEqual(['text', 'codeSpan', 'text']);
    expect(body[1]).toMatchObject({ code: 'a `{@link x}` b' });
  });

  it('keeps a lone backtick as text', () => {
    expect(plain(parseLines('A ` B').comment.body)).toBe('A ` B');
  });

  it('reads escapes', () => {
    const { comment: tree, diagnostics } = parseLines('Write \\{@link} and \\@param and \\` here.');
    expect(diagnostics).toEqual([]);
    expect(plain(tree.body)).toBe('Write {@link} and @param and ` here.');
  });

  it('keeps nested braces in an inline tag', () => {
    const body = parseLines('{@code {a: {b: 1}}}').comment.body;
    expect(body[0]).toMatchObject({ kind: 'inlineTag', name: 'code', content: '{a: {b: 1}}' });
  });
});

describe('diagnostics', () => {
  it.each([
    [['@route /home'], 'unknown-tag', 'warning'],
    [['{@frobnicate x}'], 'unknown-tag', 'warning'],
    [['@link Foo'], 'wrong-placement', 'warning'],
    [['{@param x}'], 'wrong-placement', 'warning'],
    [['See {@link Foo'], 'unclosed-inline-tag', 'error'],
    [['```ts', 'code'], 'unclosed-code-fence', 'warning'],
    [['@param {string name'], 'unclosed-type', 'error'],
    [['@param {string}'], 'missing-name', 'error'],
    [['@public yes'], 'unexpected-content', 'warning'],
    [['{@link Foo#}'], 'malformed-reference', 'warning'],
    [['@canonical Foo..Bar'], 'malformed-reference', 'warning'],
  ])('reports %j as %s', (lines, code, severity) => {
    const { diagnostics } = parseLines(...lines);
    expect(diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.severity])).toContainEqual([
      code,
      severity,
    ]);
  });

  it('reports a text that is not a doc comment and returns an empty comment', () => {
    const result = parseDocComment('/* plain */');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['not-a-doc-comment']);
    expect(withoutRanges(result.comment)).toEqual({ kind: 'docComment', body: [], blocks: [] });
  });

  it('accepts a tag from a custom registry', () => {
    const registry = new TagRegistry();
    registry.define({
      name: 'route',
      syntax: 'text',
      placements: ['block'],
      standards: ['custom'],
    });
    expect(parseDocComment(comment('@route /home'), { registry }).diagnostics).toEqual([]);
  });
});

describe('source ranges', () => {
  it('gives every node its offsets in the file', () => {
    const before = 'export const a = 1;\n\n';
    const text = comment('Adds {@link Foo}.', '@param {string} name - The `name`.');
    const source = `${before}${text}\nexport function add(name: string) {}`;
    const result = parseDocComment(source, {
      start: before.length,
      end: before.length + text.length,
    });
    const slice = (range: ISourceRange): string => source.slice(range.start, range.end);

    expect(slice(result.comment.range)).toBe(text);
    const link = result.comment.body.find((node) => node.kind === 'inlineTag');
    expect(link && slice(link.range)).toBe('{@link Foo}');
    expect(link?.kind === 'inlineTag' && link.reference && slice(link.reference.range)).toBe('Foo');
    const param = result.comment.blocks[0] as IBlockTagNode;
    expect(slice(param.nameRange)).toBe('@param');
    expect(param.type && slice(param.type.range)).toBe('{string}');
    expect(param.parameter && slice(param.parameter.range)).toBe('name');
    const span = param.content.find((node) => node.kind === 'codeSpan');
    expect(span && slice(span.range)).toBe('`name`');
  });
});
