/**
 * @fileoverview
 * @summary The types of the programs of the conformance runner.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The programs of one language: the source text of one file for each.
 * @public
 */
export interface IConformancePrograms {
  /** Writes {@linkcode OUTPUT_TEXT} to stdout and `problem` with a line end to stderr. */
  readonly output: string;
  /** Ends with the exit code 3. */
  readonly exit: string;
  /** Copies its input to stdout, and ends when the input ends. */
  readonly echo: string;
  /** Prints `ready` with a line end, then never ends. */
  readonly loop: string;
  /** Prints with no end. */
  readonly flood: string;
  /** Does not compile. */
  readonly broken: string;
}
