/**
 * @fileoverview
 * @summary Finds the projects of a workspace, the config of each project, and its role.
 * @description
 * {@linkcode discoverWorkspace} is step 1 of the pipeline (section 5 of
 * `docs/ARCHITECTURE.md`):
 *
 * ```text
 *   root --workspace hook--> globs --expand--> project folders
 *                                                   |
 *        for each folder: package.json --> manifest, name
 *                         tsconfig.json / jsconfig.json (here or in a parent) --> config
 *                         config roles > plugin roles > folder > manifest hints --> role
 * ```
 *
 * Several projects can share one config. WebKrnl, for example, has one root
 * `tsconfig.json` for all its packages. The module tree then reads only the files in the
 * folder of each project.
 *
 * @example
 * Find the projects of a repository
 * ```ts
 * const workspace = discoverWorkspace('/repo');
 * workspace.projects.map((project) => [project.name, project.role]);
 * ```
 * @author MathAid
 */

export { discoverWorkspace } from './discover.ts';
export type { IDiscoverOptions } from './discover.types.ts';
