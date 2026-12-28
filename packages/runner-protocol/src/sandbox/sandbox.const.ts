/**
 * @fileoverview
 * @summary The constants of the sandbox page.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The scripts of a sandboxed frame, in the order in which they load.
 * @type {readonly string[]}
 */
export const NAMES: readonly string[] = Object.freeze(['console-format.js', 'playground-frame.js']);
