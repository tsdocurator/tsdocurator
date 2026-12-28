/**
 * @fileoverview
 * @summary The types of the printer of doc comments.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The options of {@linkcode printDocComment}.
 * @public
 */
export interface IPrintOptions {
  /** The white space before each line after the first, for a comment inside a class. Default: none. */
  readonly indent?: string;
}
