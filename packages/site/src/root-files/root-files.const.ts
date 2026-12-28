/**
 * @fileoverview
 * @summary The constants of the files of the output root.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary The Google Fonts families of the scripts that the faces of the deck do not cover (R-28), by language.
 * @type {Readonly<Record<string, string>>}
 */
export const SCRIPT_FONTS: Readonly<Record<string, string>> = Object.freeze({
  /** Arabic script. */
  ar: 'Noto+Sans+Arabic:wght@400;500;700&family=Noto+Naskh+Arabic:wght@400;700',
  /** Arabic script. */
  fa: 'Noto+Sans+Arabic:wght@400;500;700&family=Noto+Naskh+Arabic:wght@400;700',
  /** Arabic script. */
  ur: 'Noto+Sans+Arabic:wght@400;500;700&family=Noto+Naskh+Arabic:wght@400;700',
  /** Hebrew script. */
  he: 'Noto+Sans+Hebrew:wght@400;500;700',
  /** Japanese. */
  ja: 'Noto+Sans+JP:wght@400;500;700',
  /** Simplified Chinese. */
  zh: 'Noto+Sans+SC:wght@400;500;700',
  /** Korean. */
  ko: 'Noto+Sans+KR:wght@400;500;700',
  /** Thai. */
  th: 'Noto+Sans+Thai:wght@400;500;700',
  /** Devanagari. */
  hi: 'Noto+Sans+Devanagari:wght@400;500;700',
  /** Cyrillic. */
  ru: 'Noto+Sans:wght@400;500;700',
  /** Cyrillic. */
  uk: 'Noto+Sans:wght@400;500;700',
  /** Greek. */
  el: 'Noto+Sans:wght@400;500;700',
});
