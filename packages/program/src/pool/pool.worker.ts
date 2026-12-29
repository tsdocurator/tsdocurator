/**
 * @fileoverview
 * @summary The worker that extracts projects for `extractProjects`.
 * @description
 * The pool starts this file in a worker thread. The worker gets one {@linkcode IProjectRequest} in
 * each message, extracts it with `extractProject`, and posts back one {@linkcode IWorkerReply}.
 * Each worker has its own heap, and it releases the program of a project after the reply. So a
 * large monorepo does not need one large heap.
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

import { extractProject } from '../extract-project/index.ts';
import type { IWorkerReply, IWorkerTask } from './pool.types.ts';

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
