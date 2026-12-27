/**
 * @fileoverview
 * @summary Escapes text for HTML.
 * @description The Markdown renderer, the translations and the code blocks use the same function.
 * @author MathAid
 */

/**
 * @summary Escapes text for HTML.
 * @description The result is safe as the text of an element, and as an attribute in double quotes.
 *
 * @example
 * Example 1: The text of an element
 * ```ts
 * escape('a < b'); // 'a &lt; b'
 * ```
 *
 * @example
 * Example 2: The value of an attribute
 * ```ts
 * const html = `<p title="${escape('the "main" part')}"></p>`;
 * ```
 *
 * @param {string} text The text.
 * @returns {string} The escaped text.
 * @internal
 */
export function escape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
