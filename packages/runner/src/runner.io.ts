/**
 * @fileoverview
 * @summary The I/O that more than one module of the runner needs: timers and the log.
 * @description
 * A program, an install and a request have their own I/O file.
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

/**
 * @summary Calls a function again and again.
 * @param {number} ms The time between two calls, in milliseconds.
 * @param {() => void} run The function.
 * @returns {() => void} Stops the timer.
 */
export function every(ms: number, run: () => void): () => void {
  const timer = setInterval(run, ms);
  return () => clearInterval(timer);
}

/**
 * @summary Writes a problem to the log of the server. The client does not get it.
 * @param {unknown} problem The message, or the error with its stack.
 */
export function logProblem(problem: unknown): void {
  console.error('tsdocurator-runner:', problem);
}
