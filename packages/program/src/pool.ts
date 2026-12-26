/**
 * @fileoverview
 * @summary Extracts many projects, in parallel worker threads or one after another.
 * @description
 * {@linkcode extractProjects} gives each project to a free worker thread. Each worker has
 * its own heap and keeps one program at a time, so memory stays bounded (R-02 in
 * `docs/RISKS.md`). With `workers: 0`, the projects run one after another in the current
 * thread, which is simpler to debug.
 *
 * ```text
 *   requests --> queue --> worker 1 --> results[0], results[3], ...
 *                      \-> worker 2 --> results[1], results[2], ...
 * ```
 *
 * The results keep the order of the requests.
 *
 * @example
 * Extract three projects with two workers
 * ```ts
 * const results = await extractProjects(requests, { workers: 2 });
 * ```
 * @author MathAid
 */

import { availableParallelism } from 'node:os';
import { extname } from 'node:path';
import { Worker } from 'node:worker_threads';

import type { IProjectExtraction } from '@tsdocurator/core/model';

import { extractProject, type IProjectRequest } from './extract-project.ts';
import type { IWorkerReply, IWorkerTask } from './worker.ts';

/**
 * @summary The options of {@linkcode extractProjects}.
 * @public
 */
export interface IPoolOptions {
  /** The number of worker threads. `0` runs in the current thread. Default: the number of CPUs minus one, at least one, at most the number of projects. */
  readonly workers?: number;
  /** The largest old-generation heap of each worker, in megabytes. Default: the Node default. */
  readonly maxHeapMb?: number;
}

/**
 * @summary The URL of the worker file: `worker.ts` in the repository, `worker.js` in a release.
 * @type {URL}
 */
const WORKER_URL = new URL(`./worker${extname(import.meta.url)}`, import.meta.url);

/**
 * @summary Makes a failed extraction for a request whose worker threw or stopped.
 * @param {IProjectRequest} request The request.
 * @param {string} message What went wrong.
 * @returns {IProjectExtraction} A failed extraction with one problem.
 */
function crashed(request: IProjectRequest, message: string): IProjectExtraction {
  return {
    project: request.config,
    typescriptVersion: 'unknown',
    status: 'failed',
    diagnostics: [
      { code: 0, message: `tsdocurator failed while it read this project: ${message}` },
    ],
    modules: [],
    symbols: {},
    docProblems: [],
    layout: {},
  };
}

/**
 * @summary Extracts many projects and returns the results in the order of the requests.
 *
 * @description
 * The function starts `options.workers` worker threads and gives each one the next
 * request when it is free. A project problem, such as a compile error, gives a `failed`
 * extraction, as in `extractProject`. When a worker throws or stops, its project also gets
 * a `failed` extraction with the message, and the other projects continue. The workers
 * stop when all projects are done.
 *
 * tsdocurator calls this function once for each build with all the projects of the workspace.
 *
 * @example
 * Example 1: Use the default number of workers
 * ```ts
 * const results = await extractProjects([{ config: 'packages/a/tsconfig.json' }, { config: 'packages/b/tsconfig.json' }]);
 * ```
 *
 * @example
 * Example 2: Run in the current thread, to debug
 * ```ts
 * await extractProjects(requests, { workers: 0 });
 * ```
 *
 * @param {readonly IProjectRequest[]} requests The projects.
 * @param {IPoolOptions} [options={}] The number of workers and their heap limit.
 * @returns {Promise<IProjectExtraction[]>} One extraction for each request, in order.
 *
 * @public
 */
export async function extractProjects(
  requests: readonly IProjectRequest[],
  options: IPoolOptions = {},
): Promise<IProjectExtraction[]> {
  const count = Math.min(
    options.workers ?? Math.max(1, availableParallelism() - 1),
    requests.length,
  );
  if (count <= 0) {
    return requests.map((request) => extractProject(request));
  }
  const results: IProjectExtraction[] = new Array<IProjectExtraction>(requests.length);
  let next = 0;
  const runWorker = (): Promise<void> =>
    new Promise((resolveWorker) => {
      const worker = new Worker(WORKER_URL, {
        ...(options.maxHeapMb === undefined
          ? {}
          : { resourceLimits: { maxOldGenerationSizeMb: options.maxHeapMb } }),
      });
      let current = -1;
      const give = (): void => {
        if (next >= requests.length) {
          void worker.terminate();
          return;
        }
        current = next;
        next += 1;
        const task: IWorkerTask = { index: current, request: requests[current] as IProjectRequest };
        worker.postMessage(task);
      };
      worker.on('message', (reply: IWorkerReply) => {
        const request = requests[reply.index] as IProjectRequest;
        results[reply.index] = reply.extraction ?? crashed(request, reply.error ?? 'no result');
        give();
      });
      worker.on('error', (error) => {
        if (current >= 0 && results[current] === undefined) {
          results[current] = crashed(requests[current] as IProjectRequest, error.message);
        }
      });
      worker.on('exit', () => {
        if (current >= 0 && results[current] === undefined) {
          results[current] = crashed(requests[current] as IProjectRequest, 'the worker stopped');
        }
        resolveWorker();
      });
      give();
    });
  await Promise.all(Array.from({ length: count }, runWorker));
  // A request that has no result was never given to a worker, because every worker
  // stopped early. Run it here.
  return results.map(
    (result, index) => result ?? extractProject(requests[index] as IProjectRequest),
  );
}
