/**
 * @fileoverview
 * @summary The I/O of the rules.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

/**
 * @summary Waits.
 * @param {number} ms The time in milliseconds.
 * @returns {Promise<void>}
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
