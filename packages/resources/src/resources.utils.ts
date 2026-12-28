/**
 * @fileoverview
 * @summary The helpers that more than one module of the package needs: text for HTML, and the id of a heading.
 * @description
 * They have no state and no I/O.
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

/**
 * @summary Makes the id of a heading as GitHub does: lowercase, punctuation removed, spaces as `-`.
 *
 * @description
 * Letters, numbers, marks, `_` and `-` stay. So `2.2 Which features?` becomes
 * `22-which-features`, and links that work on GitHub work on the site too.
 *
 * @example
 * Example 1: A numbered heading
 * ```ts
 * slugify('2.2 Which Javadoc features to copy'); // '22-which-javadoc-features-to-copy'
 * ```
 *
 * @example
 * Example 2: Code and other scripts
 * ```ts
 * slugify('The `Queue` class'); // 'the-queue-class'
 * slugify('Démarrer'); // 'démarrer'
 * ```
 *
 * @param {string} text The text of the heading.
 * @returns {string} The id, without the number that makes a repeated id unique.
 *
 * @public
 */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\p{Pc}\- ]/gu, '')
    .replace(/ /g, '-');
}
