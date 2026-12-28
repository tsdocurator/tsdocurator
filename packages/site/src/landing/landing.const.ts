/**
 * @fileoverview
 * @summary The constants of the first page.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The ids that a heading of a landing page cannot take.
 * @type {readonly string[]}
 */
export const RESERVED_IDS: readonly string[] = Object.freeze([
  'main',
  'tdc-nav',
  'tdc-rail',
  'tdc-tree',
  'tdc-search-input',
  'packages',
  'news',
]);
