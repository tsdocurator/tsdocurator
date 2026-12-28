/**
 * @fileoverview
 * @summary The constants of the handler of protected files.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The content types of the files of a site, by extension.
 * @type {Readonly<Record<string, string>>}
 */
export const CONTENT_TYPES: Readonly<Record<string, string>> = Object.freeze({
  /** Pages. */
  '.html': 'text/html; charset=utf-8',
  /** Data files, which are scripts. */
  '.js': 'text/javascript; charset=utf-8',
  /** Records. */
  '.json': 'application/json; charset=utf-8',
  /** Text files that a document links to. */
  '.txt': 'text/plain; charset=utf-8',
  /** Vector images. */
  '.svg': 'image/svg+xml',
  /** Images. */
  '.png': 'image/png',
  /** Images. */
  '.jpg': 'image/jpeg',
  /** Images. */
  '.jpeg': 'image/jpeg',
  /** Images. */
  '.gif': 'image/gif',
  /** Images. */
  '.webp': 'image/webp',
  /** Images. */
  '.avif': 'image/avif',
  /** Videos. */
  '.mp4': 'video/mp4',
  /** Videos. */
  '.webm': 'video/webm',
  /** Documents. */
  '.pdf': 'application/pdf',
});
