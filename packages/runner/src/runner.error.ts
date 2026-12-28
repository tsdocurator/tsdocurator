/**
 * @fileoverview
 * @summary The error that becomes an error response of the runner protocol.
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
    this.name = 'RunnerError';
    this.code = code;
    this.data = data;
  }
}
