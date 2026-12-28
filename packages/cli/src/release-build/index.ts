/**
 * @fileoverview
 * @summary Builds the docs of one past release from its commit, away from the working tree (P-033, R-59, R-60).
 * @description
 * An old release installs old dependencies, and one of them can be harmful today. So the
 * build does not touch the working tree, runs no install script, and sees no secret:
 *
 * ```text
 *   <temporary folder>/tree     a git worktree at the commit, with no hooks
 *        |
 *        +-- install             the package manager of its lockfile, no scripts, clean environment
 *        +-- tsdocurator build   a process of its own, the config of today, clean environment
 *        |
 *   <target>/<version>/          the docs, in a static site or in a framework project
 * ```
 *
 * The folder and the worktree go away at the end, also after a failure.
 *
 * @example
 * Build one release
 * ```ts
 * const target = ['--out', '/repo/docs-out'] as const;
 * const { problem } = await buildRelease({ root: '/repo', version: '1.2.0', commit, target });
 * ```
 * @author MathAid
 */

export { buildRelease, installOf } from './release-build.ts';
export { cleanEnvironment } from './release-build.utils.ts';
export type {
  IBuildReleaseOptions,
  IBuildReleaseResult,
  ICleanOptions,
  IInstall,
} from './release-build.types.ts';
