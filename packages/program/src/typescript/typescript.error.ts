/**
 * @fileoverview
 * @summary The errors of the TypeScript of a project.
 * @description
 * Each error has a `name`, so a caller can identify it and does not read the message.
 * @author MathAid
 */

import type { TTypeScriptLoadErrorCode } from './typescript.types.ts';

/**
 * @summary The error that {@linkcode loadTypeScript} throws.
 *
 * @description
 * The message tells the user what to do. One way is to install TypeScript in the project. The other
 * way is to name a TypeScript with the compiler API in the `typescript` key of the config.
 *
 * @example
 * Example 1: Report the error of one project and continue
 * ```ts
 * try {
 *   loadTypeScript({ from });
 * } catch (error) {
 *   if (error instanceof TypeScriptLoadError) console.warn(error.code, error.message);
 * }
 * ```
 *
 * @example
 * Example 2: The version of a TypeScript with no compiler API
 * ```ts
 * error.version; // '7.0.2'
 * ```
 *
 * @public
 */
export class TypeScriptLoadError extends Error {
  /** The name of the class: `TypeScriptLoadError`. */
  override readonly name = 'TypeScriptLoadError';

  /** The cause of the error. */
  readonly code: TTypeScriptLoadErrorCode;

  /** The version of the TypeScript that was found, when one was found. */
  readonly version: string | undefined;

  /**
   * @summary Makes a load error.
   * @param {TTypeScriptLoadErrorCode} code The cause.
   * @param {string} message The text for the user.
   * @param {string} [version] The version that was found.
   */
  constructor(code: TTypeScriptLoadErrorCode, message: string, version?: string) {
    super(message);
    this.code = code;
    this.version = version;
  }
}
