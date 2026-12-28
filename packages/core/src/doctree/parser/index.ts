/**
 * @fileoverview
 * @summary The doc comment parser: one `/** ... *\/` comment in, one comment tree out.
 * @description
 * The parser works in three steps:
 *
 * ```text
 *   source --stripComment--> text --find block tags--> sections --parse each--> IDocComment
 *                               |                          |
 *                         offset map              body | @tag ... | @tag ...
 * ```
 *
 * 1. {@linkcode stripComment} removes the delimiters and line prefixes and keeps a map to
 *    the source offsets.
 * 2. A block tag starts only at the start of a line, outside a code fence, as in Javadoc.
 *    So `@webkrnl/core` in the import of an example, or `@media` in CSS, is not a tag.
 * 3. The body and each block tag are read by the syntax of the tag definition. Inline
 *    content has text, code spans, code fences and inline tags.
 *
 * The parser does not throw. It reports problems as diagnostics and continues.
 *
 * @example
 * Parse a comment and read its parameters
 * ```ts
 * const { comment, diagnostics } = parseDocComment('/** Adds two numbers.\n * @param a - The first. *\/');
 * comment.blocks[0]?.parameter?.name; // 'a'
 * diagnostics.length;                 // 0
 * ```
 *
 * @see {@linkcode TagRegistry}
 * @author MathAid
 */

export { parseDocComment } from './parser.ts';
export type { IParseOptions, IParseResult } from './parser.types.ts';
