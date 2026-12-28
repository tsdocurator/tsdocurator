/**
 * @fileoverview
 * @summary The validators that more than one module of the package needs.
 * @description
 * They have no I/O.
 * @author MathAid
 */

/**
 * @summary Tells if a value is a plain object.
 * @param {unknown} value The value to examine.
 * @returns {boolean} `true` when `value` is an object that is not an array or `null`.
 */
export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
