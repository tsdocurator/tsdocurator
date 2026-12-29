/**
 * @fileoverview
 * @summary Removes the comment delimiters and line prefixes, and maps offsets back to the source.
 * @description
 * A doc comment in the source has delimiters and a ` * ` prefix on each line. The parser reads the
 * text without them. This file makes that text. It also makes a function that maps each offset of
 * the text back to an offset in the source, so every node gets a source range.
 *
 * ```text
 *   source:   /**\n   * First line.\n   *   indented\n   *\/
 *   text:     "First line.\n  indented"
 *   map:      text offset 0 --> source offset of "F"
 * ```
 *
 * A line that starts with `*` loses the white space before the `*`, the `*`, and one
 * space after it, as in Javadoc. More spaces stay, so indented code keeps its indentation.
 * In a comment with no `*` prefixes, the lines lose the indentation that they all share.
 *
 * @example
 * Strip a comment and map an offset
 * ```ts
 * const stripped = stripComment('/** A note. *\/')!;
 * stripped.text;          // 'A note.'
 * stripped.toSource(0);   // 4
 * ```
 * @author MathAid
 */

export { stripComment } from './lines.ts';
export type { ICommentText } from './lines.types.ts';
