/**
 * @fileoverview
 * @summary The constants of the logo and the favicon.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The types of image that a logo or a favicon can have, by file extension.
 * @type {Readonly<Record<string, string>>}
 */
export const TYPES: Readonly<Record<string, string>> = Object.freeze({
  /** A drawing: sharp at each size. */
  '.svg': 'image/svg+xml',
  /** A picture. */
  '.png': 'image/png',
  /** An icon file with one or more sizes. */
  '.ico': 'image/x-icon',
  /** A picture. */
  '.gif': 'image/gif',
  /** A picture. */
  '.webp': 'image/webp',
  /** A picture. */
  '.avif': 'image/avif',
  /** A picture. */
  '.jpg': 'image/jpeg',
  /** A picture. */
  '.jpeg': 'image/jpeg',
});
