/**
 * @fileoverview
 * @summary The types that more than one module of the package needs.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The result of a git command.
 * @internal
 */
export interface IGitResult {
  /** `true` when git ended with the code 0. */
  readonly ok: boolean;
  /** The standard output, with no line break at the end. */
  readonly text: string;
  /** The standard error. */
  readonly error: string;
}

/**
 * @summary A stream that the CLI can write text to, such as `process.stdout`.
 * @public
 */
export interface IWritable {
  /** Writes text to the stream. */
  readonly write: (text: string) => unknown;
}

/**
 * @summary The streams that the CLI writes to.
 * @public
 */
export interface IOutput {
  /** Normal output. */
  readonly stdout: IWritable;
  /** Problems and progress. */
  readonly stderr: IWritable;
}
