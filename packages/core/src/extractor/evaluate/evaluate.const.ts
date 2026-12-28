/**
 * @fileoverview
 * @summary The constants of the reader of constant values.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary How deep the evaluator follows `const` references before it stops.
 * @description The limit stops a cycle such as `const a = b; const b = a;`.
 * @type {number}
 */
export const MAX_DEPTH = 8;
