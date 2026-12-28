/**
 * @fileoverview
 * @summary The constants of the command `releases`.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { IReleaseStatus } from '../releases/releases.types.ts';

/**
 * @summary The text of each state in the list.
 * @type {Readonly<Record<IReleaseStatus['state'], string>>}
 */
export const STATES: Readonly<Record<IReleaseStatus['state'], string>> = Object.freeze({
  /** The site has the docs. */
  built: 'yes',
  /** `releases build` builds them. */
  chosen: 'to build',
  /** The options leave the release out. */
  'left-out': 'no',
  /** The release has no commit. */
  'no-commit': 'no commit',
});
