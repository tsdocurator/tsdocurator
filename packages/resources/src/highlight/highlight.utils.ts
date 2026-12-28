/**
 * @fileoverview
 * @summary The helpers of the syntax colors.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { NAMES } from './highlight.const.ts';

/**
 * @summary Returns the color that stands for a role in the theme.
 * @param {string} role The role.
 * @returns {string} A color, such as `#000003` for the role at place 3.
 */
export function colorOf(role: string): string {
  return `#${NAMES.indexOf(role).toString(16).padStart(6, '0')}`;
}
