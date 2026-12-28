/**
 * @fileoverview
 * @summary Round-trip tests: parse, print and parse again give the same tree, for every standard tag.
 * @description
 * For each definition in `STANDARD_TAGS`, the test makes a comment that uses the tag in
 * each placement that the definition allows, with content that fits its syntax. Then it
 * checks that `parseDocComment(printDocComment(tree))` equals `tree`, apart from ranges.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import {
  STANDARD_TAGS,
  parseDocComment,
  printDocComment,
  type ITagDefinition,
  type TTagSyntax,
} from '../../src/doctree/index.ts';
import { comment, withoutRanges } from './helpers.ts';

/**
 * @summary Sample content for a block tag of each syntax.
 * @type {Readonly<Record<TTagSyntax, readonly string[]>>}
 */
const BLOCK_SAMPLES: Readonly<Record<TTagSyntax, readonly string[]>> = {
  /** No content. */
  modifier: [''],
  /** Text with an inline link and a code span. */
  text: [' Some text with {@link Foo#bar} and `code`.'],
  /** A type, an optional name with a default, and text. */
  parameter: [' {string} [name=1] The text.'],
  /** A type and text. */
  'typed-text': [' {Promise<T>} The text.'],
  /** A constraint, a name and text. */
  'type-parameter': [' {object} T The text.'],
  /** A type, a name and text. */
  typedef: [' {object} Money The text.'],
  /** A reference with a label. */
  reference: [' Foo#bar(int, String) the label'],
  /** A title and fenced code. */
  example: ['', 'Example 1: Run it', '```ts', 'run();', '```'],
  /** A value and text. */
  value: [' {1} The text.'],
  /** Code as written. */
  code: [' a < b'],
};

/**
 * @summary Sample content for an inline tag of each syntax.
 * @type {Readonly<Record<TTagSyntax, string>>}
 */
const INLINE_SAMPLES: Readonly<Record<TTagSyntax, string>> = {
  /** No content. */
  modifier: '',
  /** Plain text. */
  text: ' a label',
  /** A name. */
  parameter: ' x',
  /** Text. */
  'typed-text': ' text',
  /** A name. */
  'type-parameter': ' T',
  /** A name. */
  typedef: ' Money',
  /** A reference with a label. */
  reference: ' Foo#bar the bar',
  /** Text. */
  example: ' run()',
  /** Text. */
  value: ' 1',
  /** Code with braces. */
  code: ' {a: 1} < b',
};

/**
 * @summary Makes the lines of a comment that uses a tag in each placement it allows.
 * @param {ITagDefinition} definition The tag definition.
 * @returns {string[]} The lines.
 */
function linesFor(definition: ITagDefinition): string[] {
  const lines = ['A body with `code` and a {@link Foo} link.', ''];
  if (definition.placements.includes('inline')) {
    lines[0] += ` Inline: {@${definition.name}${INLINE_SAMPLES[definition.syntax]}}.`;
  }
  if (definition.placements.includes('block')) {
    const [first = '', ...rest] = BLOCK_SAMPLES[definition.syntax];
    lines.push(`@${definition.name}${first}`, ...rest);
  }
  lines.push('@returns {T} The end.');
  return lines;
}

describe('round trip of every standard tag', () => {
  it.each(STANDARD_TAGS.map((definition) => [definition.name, definition] as const))(
    '@%s',
    (_name, definition) => {
      const first = parseDocComment(comment(...linesFor(definition)));
      expect(first.diagnostics).toEqual([]);
      const printed = printDocComment(first.comment);
      const second = parseDocComment(printed);
      expect(second.diagnostics).toEqual([]);
      expect(withoutRanges(second.comment)).toEqual(withoutRanges(first.comment));
    },
  );
});

describe('round trip of special content', () => {
  it.each([
    [['Escaped \\{@link} and \\@tag and a lone ` backtick.']],
    [['Text before', '```ts', 'code();', '```', 'Text after.']],
    [['Code with ``a `tick` b`` inside.']],
    [['@example', "@logged('x')", 'class A {}']],
    [['@example <caption>Only a title</caption>']],
    [['@see `Lifecycle`']],
    [['@param {T} [x] Optional with no default.']],
    [['Lines', '  indented', '', 'and a blank line.']],
  ])('%j', (lines) => {
    const first = parseDocComment(comment(...lines));
    const second = parseDocComment(printDocComment(first.comment));
    expect(withoutRanges(second.comment)).toEqual(withoutRanges(first.comment));
  });

  it('indents a comment inside a class', () => {
    const printed = printDocComment(parseDocComment(comment('A member.')).comment, {
      indent: '  ',
    });
    expect(printed).toBe('/**\n   * A member.\n   */');
  });
});
