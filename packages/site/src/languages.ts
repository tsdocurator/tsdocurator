/**
 * @fileoverview
 * @summary The names of the languages, for the language picker and the list of the versions.
 * @description
 * Each name is in its own language, so a reader finds it on a page in any language.
 *
 * @example
 * The name of French
 * ```ts
 * languageName('fr'); // 'Français'
 * ```
 * @author MathAid
 */

/**
 * @summary Returns the name of a locale in its own language, for example `Français` for `fr`.
 *
 * @example
 * Example 1: A language with a region
 * ```ts
 * languageName('pt-BR'); // 'Português (Brasil)'
 * ```
 *
 * @example
 * Example 2: A text that is not a locale
 * ```ts
 * languageName('not a locale'); // 'not a locale'
 * ```
 *
 * @param {string} locale The locale.
 * @returns {string} The name, or the locale when the runtime does not know it.
 * @internal
 */
export function languageName(locale: string): string {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale;
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  } catch {
    return locale;
  }
}
