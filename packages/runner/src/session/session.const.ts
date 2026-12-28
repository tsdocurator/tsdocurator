/**
 * @fileoverview
 * @summary The constants of a session.
 * @description
 * The list is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import { METHOD } from '@tsdocurator/runner-protocol';

/**
 * @summary The requests that the server answers. A session answers `ping` before it reads this list.
 * @type {readonly string[]}
 */
export const REQUESTS: readonly string[] = Object.freeze([
  METHOD.INITIALIZE,
  METHOD.PREPARE,
  METHOD.RUN_START,
]);
