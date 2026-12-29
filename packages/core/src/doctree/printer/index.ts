/**
 * @fileoverview
 * @summary Writes a comment tree back to the text of a doc comment.
 * @description
 * {@linkcode printDocComment} is the opposite of {@linkcode parseDocComment}. For any comment tree
 * that the parser made, parsing the printed text gives the same tree again, apart from the source
 * ranges. The round-trip tests use this property.
 *
 * ```text
 *   text --parse--> tree --print--> text' --parse--> tree'      tree' equals tree (no ranges)
 * ```
 *
 * The printer escapes text that has a meaning for the parser: `{@`, `@` at the start of a line,
 * backticks, and the closing comment delimiter.
 *
 * @example
 * Print a parsed comment
 * ```ts
 * printDocComment(parseDocComment('/** Hi. @see Foo *\/').comment);
 * // '/**\n * Hi. @see Foo\n *\/'
 * ```
 * @author MathAid
 */

export { printDocComment, printInline } from './printer.ts';
export type { IPrintOptions } from './printer.types.ts';
