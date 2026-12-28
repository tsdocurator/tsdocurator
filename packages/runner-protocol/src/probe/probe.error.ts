/**
 * @fileoverview
 * @summary The error of the client of the conformance runner.
 * @description
 * It does not leave the package: the conformance runner makes a result with `fail` from it.
 * @author MathAid
 */

/**
 * @summary A server that did not do what a rule expects. The message says what the server must do.
 */
export class ProbeError extends Error {
  /** The name of the class: `ProbeError`. */
  override readonly name = 'ProbeError';
}
