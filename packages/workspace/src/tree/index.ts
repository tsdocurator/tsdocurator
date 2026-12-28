/**
 * @fileoverview
 * @summary Builds the module tree of one project: module records, the Imports and Files views, and the page of each symbol.
 * @description
 * {@linkcode buildModuleTree} implements section 6.3 of `docs/ARCHITECTURE.md` (P-024). It
 * gets a project of the workspace and the extraction of its config, and reads only the
 * files in the folder of the project:
 *
 * ```text
 *   entry points (exports) --re-exports--> barrels --re-exports--> ...      Imports view
 *   folders --> sub-folders, barrels, files                                Files view
 *   symbol --> shallowest entry that exports it, else a namespace export,
 *              else the nearest barrel above it that exports it, else its file   canonical page
 * ```
 *
 * A barrel is a file with a barrel name (`index.ts` and the like) or a file that only
 * re-exports. A module is public when an entry point reaches it through re-exports.
 *
 * @example
 * Build the tree of a library
 * ```ts
 * const tree = buildModuleTree(project, extraction);
 * tree.imports.map((node) => node.module); // ['@fx/lib', '@fx/lib/collections']
 * ```
 * @author MathAid
 */

export { buildModuleTree } from './tree.ts';
export { DEFAULT_BARRELS, DEFAULT_EXCLUDES } from './tree.const.ts';
export type { ITreeOptions } from './tree.types.ts';
