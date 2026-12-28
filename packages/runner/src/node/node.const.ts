/**
 * @fileoverview
 * @summary The constants of the search for Node.js.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary The program that asks for the rights.
 * @type {string}
 */
export const QUESTION =
  "process.stdout.write(['fs.read','fs.write','child'].map((right)=>String(process.permission?.has(right))).join())";

/**
 * @summary The time for the answer, in milliseconds. A busy computer starts a program slowly.
 * @type {number}
 */
export const ANSWER_MS = 15_000;
