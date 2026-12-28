/**
 * @fileoverview
 * @summary The constants of the local server.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The content types of the files of a site, by extension.
 * @type {Readonly<Record<string, string>>}
 */
export const TYPES: Readonly<Record<string, string>> = Object.freeze({
  /** Pages. */
  '.html': 'text/html; charset=utf-8',
  /** Style sheets. */
  '.css': 'text/css; charset=utf-8',
  /** Scripts. */
  '.js': 'text/javascript; charset=utf-8',
  /** Data. */
  '.json': 'application/json; charset=utf-8',
  /** Vector images. */
  '.svg': 'image/svg+xml',
  /** Images. */
  '.png': 'image/png',
  /** Fonts. */
  '.woff2': 'font/woff2',
});
