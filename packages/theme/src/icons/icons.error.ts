/**
 * @fileoverview
 * @summary The error of the icons.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { TIconErrorCode } from './icons.types.ts';

/**
 * @summary A problem with an icon that a project gives: an unknown name, or a file that is not correct.
 *
 * @description
 * {@linkcode buildIcons} throws it for the first problem that it finds. `code` says which
 * problem it is, and `icon` names the icon. The message has the path of the file.
 *
 * @example
 * Example 1: Show the message with no stack
 * ```ts
 * try {
 *   buildIcons({ icons: 'design/icons' });
 * } catch (error) {
 *   if (error instanceof IconError) console.error(error.message);
 *   else throw error;
 * }
 * ```
 *
 * @example
 * Example 2: Find out if a file is missing
 * ```ts
 * error instanceof IconError && error.code === 'missing-file';
 * ```
 *
 * @public
 */
export class IconError extends Error {
  /** The name of the class: `IconError`. */
  override readonly name = 'IconError';

  /** Which problem it is. */
  readonly code: TIconErrorCode;

  /** The name of the icon, such as `class`. */
  readonly icon: string;

  /**
   * @summary Makes the error.
   * @param {TIconErrorCode} code Which problem it is.
   * @param {string} icon The name of the icon.
   * @param {string} message What is wrong, with the path of the file.
   */
  constructor(code: TIconErrorCode, icon: string, message: string) {
    super(message);
    this.code = code;
    this.icon = icon;
  }
}
