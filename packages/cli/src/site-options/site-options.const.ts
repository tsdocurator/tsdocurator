/**
 * @fileoverview
 * @summary The constants of the options of the site.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The token modes of the config and of a token set.
 * @type {ReadonlyArray<'dark' | 'contrast' | 'darkContrast'>}
 */
export const MODES: ReadonlyArray<'dark' | 'contrast' | 'darkContrast'> = Object.freeze([
  'dark',
  'contrast',
  'darkContrast',
]);
