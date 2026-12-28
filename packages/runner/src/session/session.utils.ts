/**
 * @fileoverview
 * @summary The helpers of a session.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * @summary Compares two secrets in a time that does not depend on their text.
 * @param {string} left The first.
 * @param {string} right The second.
 * @returns {boolean} Whether they are the same.
 */
export function sameSecret(left: string, right: string): boolean {
  const digest = (text: string): Buffer => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(left), digest(right));
}
