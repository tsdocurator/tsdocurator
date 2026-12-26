/**
 * @fileoverview
 * @summary Finds the packages of the documented workspace, so that examples use their source.
 * @description
 * An example of a package imports that package. The registry can have an older version of it,
 * or none. So the server maps each import path of the workspace to its source file:
 *
 * ```text
 *   @fx/lib/queue --exports--> ./dist/queue.js --src for dist--> packages/lib/src/queue.ts
 * ```
 *
 * A package whose `exports` do not map to `src` is found through `node_modules`, so it needs
 * its build.
 * @author MathAid
 */

import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { discoverWorkspace, resolveEntryPoints } from '@tsdocurator/workspace';

import type { IPackageSources } from './compile.ts';

/**
 * @summary The packages of a workspace.
 * @public
 */
export interface IWorkspacePackages extends IPackageSources {
  /** The names of the packages. */
  readonly names: ReadonlySet<string>;
}

/**
 * @summary Lists the source files of a folder, with no tests and no declarations.
 * @param {string} folder The folder.
 * @param {string} prefix The start of each path of the result.
 * @returns {string[]} The files, relative to the project folder.
 */
function sourceFiles(folder: string, prefix: string): string[] {
  let names;
  try {
    names = readdirSync(folder, { withFileTypes: true });
  } catch {
    return [];
  }
  return names.flatMap((entry) => {
    const path = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' ? [] : sourceFiles(join(folder, entry.name), path);
    }
    return /(?<!\.d)\.[cm]?[jt]sx?$/.test(entry.name) ? [path] : [];
  });
}

/**
 * @summary Reads the packages of a workspace.
 *
 * @example
 * Example 1: The source file of an import path
 * ```ts
 * readWorkspacePackages('/repo').entries.get('@webkrnl/core'); // '/repo/packages/core/src/index.ts'
 * ```
 *
 * @example
 * Example 2: No workspace
 * ```ts
 * readWorkspacePackages(undefined).folders; // []
 * ```
 *
 * @param {string | undefined} root The folder of the workspace, or `undefined` for none.
 * @returns {IWorkspacePackages} The packages.
 *
 * @throws {Error} When a manifest of the workspace is not JSON.
 *
 * @public
 */
export function readWorkspacePackages(root: string | undefined): IWorkspacePackages {
  const entries = new Map<string, string>();
  const names = new Set<string>();
  if (root === undefined) {
    return { entries, names, folders: [] };
  }
  const workspace = discoverWorkspace(root);
  const folders = [workspace.root];
  for (const project of workspace.projects) {
    if (project.role === 'ignored') {
      continue;
    }
    const folder = join(workspace.root, project.dir);
    names.add(project.name);
    folders.push(folder);
    const files = sourceFiles(join(folder, 'src'), 'src');
    const layout = { rootDir: 'src', outDir: 'dist' };
    for (const entry of resolveEntryPoints(project.name, project.manifest, files, layout).entries) {
      entries.set(entry.importPath, join(folder, entry.file));
    }
  }
  return { entries, names, folders: [...new Set(folders)] };
}
