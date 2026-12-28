/**
 * @fileoverview
 * @summary The types of the lines of a comment.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The text of a doc comment with no delimiters or prefixes, and its offset map.
 * @description
 * `text` joins the lines with `\n`. `toSource` maps an offset in `text` to an offset in
 * the source that {@linkcode stripComment} got.
 * @public
 */
export interface ICommentText {
  /** The text of the comment, with no delimiters or line prefixes. */
  readonly text: string;
  /** Maps an offset in `text` to an offset in the source. */
  readonly toSource: (offset: number) => number;
}
