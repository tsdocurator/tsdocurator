/**
 * @fileoverview
 * @summary The I/O of the pool of workers: the worker threads and the number of processors.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { availableParallelism } from 'node:os';
import { extname } from 'node:path';
import { Worker } from 'node:worker_threads';

/**
 * @summary The URL of the worker file: `pool.worker.ts` in the repository, `pool.worker.js` in a release.
 * @type {URL}
 */
const WORKER_URL = new URL(`./pool.worker${extname(import.meta.url)}`, import.meta.url);

/**
 * @summary Returns the number of workers for this computer: one less than its processors, and 1 at least.
 * @returns {number} The number.
 */
export function defaultWorkerCount(): number {
  return Math.max(1, availableParallelism() - 1);
}

/**
 * @summary Starts one worker. The caller stops it with `terminate`.
 * @param {number | undefined} maxHeapMb The largest heap of the worker in megabytes, or `undefined` for the default of Node.js.
 * @returns {Worker} The worker.
 */
export function startWorker(maxHeapMb: number | undefined): Worker {
  return new Worker(WORKER_URL, {
    ...(maxHeapMb === undefined ? {} : { resourceLimits: { maxOldGenerationSizeMb: maxHeapMb } }),
  });
}
