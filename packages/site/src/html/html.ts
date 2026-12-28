/**
 * @fileoverview
 * @summary Escapes text for HTML, so no text of the model can add markup to a page (R-21).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { ENTITIES } from './html.const.ts';

/**
 * @summary Escapes text for an HTML element or an attribute.
 *
 * @description
 * The function replaces `&`, `<`, `>`, `"` and `'` with their entities. The result is safe
 * in element content and in quoted attribute values.
 *
 * @example
 * Example 1: A type with angle brackets
 * ```ts
 * escapeHtml('PriorityQueue<T>'); // 'PriorityQueue&lt;T&gt;'
 * ```
 *
 * @example
 * Example 2: Text that tries to add a script
 * ```ts
 * escapeHtml('<script>alert(1)</script>'); // '&lt;script&gt;alert(1)&lt;/script&gt;'
 * ```
 *
 * @param {string} text The text.
 * @returns {string} The escaped text.
 *
 * @public
 */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ENTITIES[char] as string);
}

/**
 * @summary Escapes a URL for an `href` or `src` attribute, and refuses script URLs.
 *
 * @description
 * A URL with the `javascript:`, `vbscript:` or `data:` scheme becomes `#`, so a link in
 * a doc comment cannot run code. The check ignores spaces and control characters, as
 * browsers do. Other URLs are escaped as attribute text.
 *
 * @example
 * Example 1: A web address
 * ```ts
 * escapeUrl('https://example.com/?a=1&b=2'); // 'https://example.com/?a=1&amp;b=2'
 * ```
 *
 * @example
 * Example 2: A script URL
 * ```ts
 * escapeUrl('javascript:alert(1)'); // '#'
 * ```
 *
 * @param {string} url The URL.
 * @returns {string} The escaped URL, or `#`.
 *
 * @public
 */
export function escapeUrl(url: string): string {
  // Browsers ignore control characters and spaces in a scheme, so `java\tscript:` also runs code.
  // eslint-disable-next-line no-control-regex
  const scheme = url.replace(/[\u0000- ]/g, '');
  return /^(?:javascript|vbscript|data):/i.test(scheme) ? '#' : escapeHtml(url);
}

/**
 * @summary Escapes text for a quoted attribute value. The same as {@linkcode escapeHtml}.
 * @param {string} text The text.
 * @returns {string} The escaped text.
 * @public
 */
export function escapeAttribute(text: string): string {
  return escapeHtml(text);
}

/**
 * @summary Writes a value as JSON for a script.
 * @description
 * Each `<` is escaped, so a text of the value cannot close the script element when a page inlines the data.
 * @param {unknown} value The value.
 * @returns {string} The JSON.
 */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/**
 * @summary Writes the attribute `aria-current` of a link, for the item where the reader is.
 * @param {boolean} current The link is the current one.
 * @param {string} [value='page'] `page` for the page itself, or `true` for a part that has the page.
 * @returns {string} The attribute with a space before it, or an empty text.
 */
export function currentAttribute(current: boolean, value: 'page' | 'true' = 'page'): string {
  return current ? ` aria-current="${value}"` : '';
}
