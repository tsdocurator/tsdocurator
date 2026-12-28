/**
 * @fileoverview
 * @summary The helpers of the client of the conformance runner.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { ProbeError } from './probe.error.ts';

/**
 * @summary Fails the rule when a condition is false.
 * @param {boolean} condition The condition.
 * @param {string} message What the server must do.
 * @returns {void}
 * @throws {ProbeError} When the condition is false.
 */
export function expect(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new ProbeError(message);
  }
}
