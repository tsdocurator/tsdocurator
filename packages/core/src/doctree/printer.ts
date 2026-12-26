/**
 * @fileoverview
 * @summary Writes a comment tree back to the text of a doc comment.
 * @description
 * {@linkcode printDocComment} is the opposite of {@linkcode parseDocComment}. For any comment
 * tree that the parser made, parsing the printed text gives the same tree again, apart
 * from the source ranges. The round-trip tests of milestone M1 use this property.
 *
 * ```text
 *   text --parse--> tree --print--> text' --parse--> tree'      tree' equals tree (no ranges)
 * ```
 *
 * The printer escapes what the parser would read in another way: `{@` in text, `@` at the
 * start of a line in text, backticks in text, and the closing comment delimiter.
 *
 * @example
 * Print a parsed comment
 * ```ts
 * printDocComment(parseDocComment('/** Hi. @see Foo *\/').comment);
 * // '/**\n * Hi. @see Foo\n *\/'
 * ```
 * @author MathAid
 */

import type { IBlockTagNode, IDocComment, IInlineNode } from './types.ts';

/**
 * @summary The options of {@linkcode printDocComment}.
 * @public
 */
export interface IPrintOptions {
  /** The white space before each line after the first, for a comment inside a class. Default: none. */
  readonly indent?: string;
}

/**
 * @summary Escapes text so the parser reads it as the same text.
 * @param {string} text The text of a text node.
 * @returns {string} The escaped text.
 */
function escapeText(text: string): string {
  return text
    .replace(/\\(?=[{}@`\\])/g, '\\\\')
    .replace(/\{@/g, '\\{@')
    .replace(/`/g, '\\`')
    .replace(/(^|\n)([ \t]*)@/g, '$1$2\\@');
}

/**
 * @summary Writes a code span with enough backticks for the code inside.
 * @param {string} code The code.
 * @returns {string} The code span.
 */
function printCodeSpan(code: string): string {
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  const pad =
    code.startsWith('`') ||
    code.endsWith('`') ||
    (code.startsWith(' ') && code.endsWith(' ') && code.trim() !== '');
  return pad ? `${fence} ${code} ${fence}` : `${fence}${code}${fence}`;
}

/**
 * @summary Writes inline nodes as the text of a doc comment, so the parser reads the same nodes back.
 *
 * @description
 * Text is escaped where the parser would read it another way (`{@`, backticks, a `@` at
 * the start of a line). Code spans get enough backticks for the code inside, inline tags
 * keep their name and content, and a code fence starts and ends on its own line. The
 * translation catalogs use this text as the source of a part of a comment (P-019).
 *
 * @example
 * Example 1: The summary of a comment
 * ```ts
 * printInline(comment.body); // 'Returns the first value. See {@link Queue.dequeue}.'
 * ```
 *
 * @example
 * Example 2: Read the text back
 * ```ts
 * parseDocComment(`/** ${printInline(nodes)} *\/`).comment.body; // the same nodes
 * ```
 *
 * @param {readonly IInlineNode[]} nodes The nodes.
 * @returns {string} The text.
 *
 * @public
 */
export function printInline(nodes: readonly IInlineNode[]): string {
  let out = '';
  for (const node of nodes) {
    switch (node.kind) {
      case 'text':
        out += escapeText(node.text);
        break;
      case 'codeSpan':
        out += printCodeSpan(node.code);
        break;
      case 'inlineTag':
        out += node.content === '' ? `{@${node.name}}` : `{@${node.name} ${node.content}}`;
        break;
      case 'codeFence': {
        if (!node.fenced) {
          out += node.code;
          break;
        }
        const longest = Math.max(
          2,
          ...(node.code.match(/^[ \t]*(`{3,})/gm) ?? []).map((run) => run.trim().length),
        );
        const fence = `${node.indent ?? ''}${'`'.repeat(longest + 1)}`;
        if (out !== '' && !out.endsWith('\n')) {
          out += '\n';
        }
        out += `${fence}${node.info === '' ? '' : node.info}\n`;
        out += node.code === '' ? '' : `${node.code}\n`;
        out += `${fence}\n`;
        break;
      }
    }
  }
  return out.replace(/\n$/, '');
}

/**
 * @summary Writes one block tag.
 * @param {IBlockTagNode} block The block tag.
 * @returns {string} The text of the tag, with line breaks.
 */
function printBlock(block: IBlockTagNode): string {
  let head = `@${block.name}`;
  if (block.type !== undefined) {
    head += ` {${block.type.text}}`;
  }
  if (block.parameter !== undefined) {
    const { name, optional, defaultValue } = block.parameter;
    head += optional
      ? ` [${name}${defaultValue === undefined ? '' : `=${defaultValue}`}]`
      : ` ${name}`;
  }
  // A reference read from a code span (`@see \`Foo\``) is already in the content.
  const first = block.content[0];
  const inContent = first?.kind === 'codeSpan' && first.code.trim() === block.reference?.text;
  if (block.reference !== undefined && !inContent) {
    head += ` ${block.reference.text}`;
  }
  const content = printInline(block.content);
  const startsWithCode = first?.kind === 'codeFence';
  if (block.title !== undefined) {
    // With no fenced code, only a JSDoc caption keeps the title apart from the code.
    const fenced = first?.kind === 'codeFence' && first.fenced;
    const title = fenced ? block.title : `<caption>${block.title}</caption>`;
    return content === '' ? `${head}\n${title}` : `${head}\n${title}\n${content}`;
  }
  if (content === '') {
    return head;
  }
  return startsWithCode ? `${head}\n${content}` : `${head} ${content}`;
}

/**
 * @summary Writes a comment tree as the text of a doc comment.
 *
 * @description
 * The function writes the body, an empty line, and each block tag, with a ` * ` prefix on
 * each line. It escapes the text so that {@linkcode parseDocComment} reads it as the same
 * tree. It does not keep the line breaks and spaces of the original text where the tree
 * does not record them, for example the space between a tag name and its content.
 *
 * Use it to write a comment that a tool changed, for example a comment with a converted
 * `{@link}` reference, and in the round-trip tests.
 *
 * @example
 * Example 1: A body and a parameter
 * ```ts
 * printDocComment(parseDocComment('/** Adds. @param a - The first. *\/').comment);
 * ```
 *
 * @example
 * Example 2: A comment inside a class
 * ```ts
 * printDocComment(comment, { indent: '  ' });
 * // '/**\n   * ...\n   *\/'
 * ```
 *
 * @param {IDocComment} comment The comment tree.
 * @param {IPrintOptions} [options={}] The indentation.
 * @returns {string} The doc comment, from `/**` to the closing delimiter.
 *
 * @public
 */
export function printDocComment(comment: IDocComment, options: IPrintOptions = {}): string {
  const indent = options.indent ?? '';
  const body = printInline(comment.body);
  const blocks = comment.blocks.map(printBlock).join('\n');
  const text = body === '' ? blocks : blocks === '' ? body : `${body}\n\n${blocks}`;
  const lines = text.replace(/\*\//g, '*\\/').split('\n');
  const inner = lines.map((line) => (line === '' ? `${indent} *` : `${indent} * ${line}`));
  return ['/**', ...inner, `${indent} */`].join('\n');
}
