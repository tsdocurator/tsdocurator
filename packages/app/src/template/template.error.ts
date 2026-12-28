/**
 * @fileoverview
 * @summary The error of the record of a framework project.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary A record of a framework project (`.tsdocurator/app.json`) that is missing or not correct.
 *
 * @description
 * {@linkcode upgradeApp} throws it before it changes a file. The record has the first copy of the
 * template. Without it, nobody can say which lines are from the user. The message says what to do.
 *
 * @example
 * Example 1: Show the message with no stack
 * ```ts
 * try {
 *   upgradeApp('docs-app');
 * } catch (error) {
 *   if (error instanceof AppRecordError) console.error(error.message);
 *   else throw error;
 * }
 * ```
 *
 * @example
 * Example 2: Find out if the file is there
 * ```ts
 * error instanceof AppRecordError && error.cause !== undefined; // the error of the file system or of JSON
 * ```
 *
 * @public
 */
export class AppRecordError extends Error {
  /** The name of the class: `AppRecordError`. */
  override readonly name = 'AppRecordError';

  /** The path of the record. */
  readonly file: string;

  /**
   * @summary Makes the error.
   * @param {string} file The path of the record.
   * @param {string} problem What is wrong, as the end of a sentence that starts with the file.
   * @param {ErrorOptions} [options] The original error, as `cause`.
   */
  constructor(file: string, problem: string, options?: ErrorOptions) {
    super(`The file ${file} ${problem}`, options);
    this.file = file;
  }
}
