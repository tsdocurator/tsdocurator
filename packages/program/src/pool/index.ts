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

export { extractProjects } from './pool.ts';
export type { IPoolOptions, IWorkerReply, IWorkerTask } from './pool.types.ts';
