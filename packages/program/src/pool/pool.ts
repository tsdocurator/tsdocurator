/**
 * @fileoverview
 * @summary Extracts many projects, in parallel worker threads or one after another.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IProjectExtraction } from '@tsdocurator/core/model';

import type { IProjectRequest } from '../extract-project/extract-project.types.ts';
import { extractProject } from '../extract-project/index.ts';
import { defaultWorkerCount, startWorker } from './pool.io.ts';
import type { IPoolOptions, IWorkerReply, IWorkerTask } from './pool.types.ts';
import { crashed } from './pool.utils.ts';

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
  const count = Math.min(options.workers ?? defaultWorkerCount(), requests.length);
  if (count <= 0) {
    return requests.map((request) => extractProject(request));
  }
  const results: IProjectExtraction[] = new Array<IProjectExtraction>(requests.length);
  let next = 0;
  const runWorker = (): Promise<void> =>
    new Promise((resolveWorker) => {
      const worker = startWorker(options.maxHeapMb);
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
