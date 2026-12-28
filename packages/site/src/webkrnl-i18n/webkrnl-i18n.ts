/**
 * @fileoverview
 * @summary The adapter of the Translation of `@webkrnl/branding`: the ICU engine and the locale functions that the site uses.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import {
  createFormatContext as createWebkrnlContext,
  type IFormatContext,
} from '@webkrnl/branding';

export {
  canonicalLocale,
  formatMessage,
  parseMessage,
  textDirection,
  type IFormatContext,
  type TCompiledMessage,
} from '@webkrnl/branding';

/**
 * @summary Makes the formatting context of a locale, with no escaping.
 * @description The site escapes the text itself, where it writes the HTML.
 * @param {string} locale The locale.
 * @returns {IFormatContext} The context.
 * @public
 */
export function createFormatContext(locale: string): IFormatContext {
  return createWebkrnlContext(locale, { escape: false });
}
