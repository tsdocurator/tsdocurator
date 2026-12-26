/**
 * @fileoverview
 * @summary The adapter of the Translation of `@webkrnl/branding`: the ICU engine and the locale functions that the site uses.
 * @description
 * The rest of the package imports the Translation only from here, so a change of WebKrnl
 * touches one file (A-37).
 *
 * ```text
 *   i18n.ts --> webkrnl-i18n.ts --> @webkrnl/branding (parseMessage, formatMessage, ...)
 * ```
 *
 * @example
 * Format a plural
 * ```ts
 * formatMessage(parseMessage('{count, plural, one {# result} other {# results}}'), { count: 2 }, createFormatContext('en'));
 * ```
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
