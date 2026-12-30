/**
 * @fileoverview
 * @summary The `@tsdocurator/workspace` entry point: workspace discovery, project roles and module trees.
 * @description
 * This package runs step 1 of the pipeline and builds the module tree of each project.
 *
 * | Export                  | Use                                                   |
 * | ----------------------- | ----------------------------------------------------- |
 * | `discoverWorkspace`     | Find the projects, their configs and their roles      |
 * | `buildModuleTree`       | Build the module tree of one project                  |
 * | `resolveEntryPoints`    | Map the `exports` of a package to source files         |
 * | `expandWorkspaceGlobs`  | Find the folders that workspace globs name             |
 * | `BUILT_IN_WORKSPACES`   | The built-in workspace hooks                          |
 * | `folderEntries`         | Read a folder in one order on every runtime           |
 * | `isAppProject`          | Find a framework project, which is not documented     |
 * | `dataFilePath`          | Find a script or a template that is only data          |
 *
 * @example
 * Discover a workspace and build the tree of each documented project
 * ```ts
 * import { buildModuleTree, discoverWorkspace } from '@tsdocurator/workspace';
 * import { extractProjects } from '@tsdocurator/program';
 *
 * const workspace = discoverWorkspace(root);
 * const projects = workspace.projects.filter((project) => project.role !== 'ignored' && project.config !== undefined);
 * const extractions = await extractProjects(projects.map((project) => ({ config: `${root}/${project.config}` })));
 * const trees = projects.map((project, index) => buildModuleTree(project, extractions[index]!));
 * ```
 * @author MathAid
 */

export { DATA_ENDING, dataFileName, dataFilePath } from './data-file/index.ts';
export { discoverWorkspace, type IDiscoverOptions } from './discover/index.ts';
export {
  DEFAULT_CONDITIONS,
  resolveEntryPoints,
  type IEntryPoint,
  type IEntryResult,
} from './entries/index.ts';
export { APP_FILE, folderEntries, isAppProject } from './folder/index.ts';
export { expandWorkspaceGlobs, globToRegExp } from './glob/index.ts';
export { BUILT_IN_WORKSPACES, readPnpmPackages } from './managers/index.ts';
export {
  DEFAULT_BARRELS,
  DEFAULT_EXCLUDES,
  buildModuleTree,
  type ITreeOptions,
} from './tree/index.ts';
