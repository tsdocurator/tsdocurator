/**
 * @fileoverview
 * @summary The constants of the generator.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary The size of a search index, in characters, above which the search runs in a worker.
 * @description
 * A worker keeps a slow query from blocking typing, but each query then waits for a message in both
 * directions. On a phone with the CPU 4× slower and the WebKrnl index of 130 KB, the worker made
 * the search about 1.6 times slower. So only a large index uses the worker.
 * @type {number}
 */
export const SEARCH_WORKER_SIZE = 1_000_000;
