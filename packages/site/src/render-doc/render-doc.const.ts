/**
 * @fileoverview
 * @summary The constants of the HTML of a comment.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary A line that starts a list item, in Markdown.
 * @type {RegExp}
 */
export const LIST_ITEM = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]/m;

/**
 * @summary The standard tags with text that {@linkcode otherBlocks} returns. Each other standard tag has its own place on a page, or is not for the reader, such as `@privateRemarks`.
 * @type {readonly string[]}
 */
export const OTHER_STANDARD: readonly string[] = Object.freeze([
  'event',
  'fires',
  'listens',
  'mixes',
  'provides',
  'requires',
  'serial',
  'serialData',
  'serialField',
  'todo',
  'tutorial',
  'uses',
  'yields',
]);
