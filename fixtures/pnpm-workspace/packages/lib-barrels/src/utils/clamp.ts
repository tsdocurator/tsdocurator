/**
 * Keeps a number between two limits. The wildcard subpath `@fx/lib-barrels/utils/clamp`
 * exports this file, and the root entry point exports it as `limit`.
 * @param value - The number.
 * @param min - The lower limit.
 * @param max - The upper limit.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
