/**
 * @fileoverview
 * @summary The constants of the escapes.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The HTML entity of each character that text must not hold as it is.
 * @type {Readonly<Record<string, string>>}
 */
export const ENTITIES: Readonly<Record<string, string>> = Object.freeze({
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
});
