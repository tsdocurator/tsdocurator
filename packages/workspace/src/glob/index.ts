/**
 * @fileoverview
 * @summary Matches workspace globs, such as `packages/*` and `!**\/test/**`, and finds the folders they name.
 * @description
 * Workspace globs name the folders of the projects (in `pnpm-workspace.yaml` or in the
 * `workspaces` field of `package.json`). This file supports the forms that workspaces use:
 *
 * | Glob part | Matches                                   |
 * | --------- | ----------------------------------------- |
 * | `*`       | Any characters in one folder name         |
 * | `?`       | One character in one folder name          |
 * | `**`      | Any number of folders, also none          |
 * | `!` first | Excludes the folders that the rest matches |
 *
 * The search skips `node_modules`, `.git` and other folders whose names start with `.`.
 *
 * @example
 * Find the project folders of a pnpm workspace
 * ```ts
 * expandWorkspaceGlobs('/repo', ['packages/*', 'apps/*', '!**\/fixtures/**']);
 * // ['apps/web', 'packages/core']
 * ```
 * @author MathAid
 */

export { expandWorkspaceGlobs } from './glob.ts';
export { globToRegExp } from './glob.utils.ts';
