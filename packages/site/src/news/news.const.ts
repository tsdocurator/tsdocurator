/**
 * @fileoverview
 * @summary The constants of the news.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The content types of feed files, by extension.
 * @type {Readonly<Record<string, string>>}
 */
export const FILE_TYPES: Readonly<Record<string, string>> = Object.freeze({
  /** JSON. */
  '.json': 'application/json',
  /** HTML. */
  '.html': 'text/html',
  /** HTML. */
  '.htm': 'text/html',
  /** Markdown. */
  '.md': 'text/markdown',
});
