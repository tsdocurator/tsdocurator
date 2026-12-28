/**
 * @fileoverview
 * @summary The constants of the signature of a symbol.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The modifiers that a signature shows before the name, in order.
 * @type {readonly string[]}
 */
export const SHOWN_MODIFIERS: readonly string[] = Object.freeze([
  'private',
  'protected',
  'static',
  'abstract',
  'readonly',
  'async',
]);
