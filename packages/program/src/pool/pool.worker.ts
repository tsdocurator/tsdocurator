/**
 * @fileoverview
 * @summary The worker that extracts projects for `extractProjects`.
 * @description
 * The pool starts this file in a worker thread. The worker gets one
 * {@linkcode IProjectRequest} in each message, extracts it with `extractProject`, and posts
 * back one {@linkcode IWorkerReply}. Each worker has its own heap, and the program of a
 * project is free after the reply, so a large monorepo does not need one large heap.
 *
 * ```text
 *   pool --request--> worker --extractProject--> reply --> pool
 * ```
 *
 * @example
 * The pool starts the worker
 * ```ts
 * new Worker(new URL('./pool.worker.ts', import.meta.url));
 * ```
 * @author MathAid
 */

import { parentPort } from 'node:worker_threads';

import type { IProjectExtraction } from '@tsdocurator/core/model';

import { extractProject, type IProjectRequest } from '../extract-project/index.ts';

/**
 * @summary The message that a worker posts back for one request.
 * @description
 * `extraction` is set when the extraction ran. `error` is set when it threw, which
 * means a bug in tsdocurator, not a problem of the project.
 * @public
 */
export interface IWorkerReply {
  /** The position of the request in the list of the pool. */
  readonly index: number;
  /** The extraction, when it ran. */
  readonly extraction?: IProjectExtraction;
  /** The message of the error, when the extraction threw. */
  readonly error?: string;
}

/**
 * @summary The message that the pool posts to a worker.
 * @public
 */
export interface IWorkerTask {
  /** The position of the request in the list of the pool. */
  readonly index: number;
  /** The project to extract. */
  readonly request: IProjectRequest;
}

parentPort?.on('message', (task: IWorkerTask) => {
  let reply: IWorkerReply;
  try {
    reply = { index: task.index, extraction: extractProject(task.request) };
  } catch (error) {
    reply = {
      index: task.index,
      error: error instanceof Error ? (error.stack ?? error.message) : String(error),
    };
  }
  parentPort?.postMessage(reply);
});
