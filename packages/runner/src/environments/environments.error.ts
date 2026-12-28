/**
 * @fileoverview
 * @summary The error of the environments.
 * @description
 * It does not leave the package: the log of the server has its message, and the client gets no details.
 * @author MathAid
 */

/**
 * @summary An install that did not work. The message has the end of the output of npm.
 */
export class InstallError extends Error {
  /** The name of the class: `InstallError`. */
  override readonly name = 'InstallError';
}
