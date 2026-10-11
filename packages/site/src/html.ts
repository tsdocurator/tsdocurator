/**
 * @fileoverview
 * @summary Escapes text for HTML, so no text of the model can add markup to a page (R-21).
 * @description
 * Every text that comes from the model (names, doc comments, types, messages) goes
 * through {@linkcode escapeHtml} or {@linkcode escapeAttribute} before it reaches a page.
 * Templates join the escaped parts with markup that they write themselves.
 *
 * @example
 * Write a name into a heading
 * ```ts
 * `<h1>${escapeHtml(symbol.name)}</h1>`;
 * ```
 * @author MathAid
 */

/**
 * @summary The HTML entity of each character that text must not hold as it is.
 * @type {Readonly<Record<string, string>>}
 */
const ENTITIES: Readonly<Record<string, string>> = {
  /** Starts an entity. */
  '&': '&amp;',
  /** Starts a tag. */
  '<': '&lt;',
  /** Ends a tag. */
  '>': '&gt;',
  /** Ends a double-quoted attribute. */
  '"': '&quot;',
  /** Ends a single-quoted attribute. */
  "'": '&#39;',
};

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
