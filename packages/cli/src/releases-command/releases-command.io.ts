/**
 * @fileoverview
 * @summary The I/O of the command `releases`.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

/**
 * @summary Calls a function when the user stops the command with Ctrl+C.
 * @param {() => void} run The function. It runs at most one time.
 * @returns {() => void} Ends the wait.
 */
export function onInterrupt(run: () => void): () => void {
  process.once('SIGINT', run);
  return () => process.off('SIGINT', run);
}
