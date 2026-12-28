/**
 * @fileoverview
 * @summary The types of the pool of workers.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IProjectExtraction } from '@tsdocurator/core/model';

import type { IProjectRequest } from '../extract-project/extract-project.types.ts';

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
