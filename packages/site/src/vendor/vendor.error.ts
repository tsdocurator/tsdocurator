/**
 * @fileoverview
 * @summary The error of the copy of WebKrnl.
 * @description
 * The error has a `code`, so a caller does not need the message.
 * @author MathAid
 */

import type { TVendorProblem } from './vendor.types.ts';

/**
 * @summary An error in the copy of WebKrnl for the browser: the installed packages are not the ones that the site needs.
 * @public
 */
export class VendorError extends Error {
  /** The name of the class: `VendorError`. */
  override readonly name = 'VendorError';

  /** What is wrong. */
  readonly code: TVendorProblem;

  /**
   * @summary Makes the error.
   * @param {TVendorProblem} code What is wrong.
   * @param {string} message The message.
   */
  constructor(code: TVendorProblem, message: string) {
    super(message);
    this.code = code;
  }
}
