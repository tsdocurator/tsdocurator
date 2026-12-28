/**
 * @fileoverview
 * @summary The types of the reader of signatures.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The text of a type with no comments.
 */
export interface ICleanText {
  /** The text. */
  readonly text: string;
  /** Returns the place in `text` of a place in the text as written. */
  readonly placeOf: (offset: number) => number;
}
