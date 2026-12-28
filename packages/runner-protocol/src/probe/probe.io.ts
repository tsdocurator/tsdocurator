/**
 * @fileoverview
 * @summary The I/O of the client of the conformance runner: the timer of a wait.
 * @description
 * The channel is in the module `channel`.
 * @author MathAid
 */

/**
 * @summary Calls a function one time, later.
 * @param {number} ms The time in milliseconds.
 * @param {() => void} run The function.
 * @returns {() => void} Stops the timer.
 */
export function after(ms: number, run: () => void): () => void {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
}
