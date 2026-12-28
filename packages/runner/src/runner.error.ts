/**
 * @fileoverview
 * @summary The errors of the runner.
 * @description
 * | The class          | Who sees it                                             |
 * | ------------------ | ------------------------------------------------------- |
 * | `RunnerError`      | The client, as an error response of the runner protocol |
 * | `NodeMissingError` | The person who starts the server                        |
 * @author MathAid
 */

import type { IErrorData } from '@tsdocurator/runner-protocol';

/**
 * @summary A problem that the client must see, with its code.
 *
 * @example
 * Refuse a request
 * ```ts
 * throw new RunnerError(ERROR_CODE.UNKNOWN_RUNTIME, 'The server has no runtime "deno".');
 * ```
 * @public
 */
export class RunnerError extends Error {
  /** The name of the class: `RunnerError`. */
  override readonly name = 'RunnerError';

  /** The code, one of `ERROR_CODE`. */
  readonly code: number;

  /** The details. */
  readonly data: IErrorData | undefined;

  /**
   * @summary Makes the error.
   * @param {number} code The code.
   * @param {string} message One sentence for a person.
   * @param {IErrorData} [data] The details.
   */
  constructor(code: number, message: string, data?: IErrorData) {
    super(message);
    this.code = code;
    this.data = data;
  }
}

/**
 * @summary No Node.js that can take the rights of a program away.
 *
 * @description
 * {@linkcode serveRunner} rejects with it, and does not start. The message says which version is
 * necessary. The runner does not run a program with no limits instead (R-22).
 *
 * @example
 * Say what to install
 * ```ts
 * try {
 *   await serveRunner();
 * } catch (error) {
 *   if (error instanceof NodeMissingError) console.error(error.message);
 *   else throw error;
 * }
 * ```
 *
 * @public
 */
export class NodeMissingError extends Error {
  /** The name of the class: `NodeMissingError`. */
  override readonly name = 'NodeMissingError';
}
