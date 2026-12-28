/**
 * @fileoverview
 * @summary The constants of the merge of two changes.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The names in the marks of a conflict.
 * @internal
 */
export const CONFLICT_MARKS = Object.freeze({
  /** Before the lines of the user. */
  ours: '<<<<<<< yours',
  /** Between the two. */
  middle: '=======',
  /** After the lines of the template. */
  theirs: '>>>>>>> template',
} as const);
