/**
 * @fileoverview
 * @summary The I/O of the tags of a project.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

import { TSDOC_FILE } from './tsdoc.const.ts';

/**
 * @summary Finds the `tsdoc.json` that is nearest to a project folder.
 *
 * @description
 * It looks in the folder, then in each folder above it, and stops after `root`. When the
 * project folder is not inside `root`, it looks only in the project folder. So a file
 * outside the workspace never changes the docs.
 *
 * @example
 * A file at the root of a monorepo
 * ```ts
 * findTsdocFile('C:/work/packages/api', 'C:/work'); // 'C:\\work\\tsdoc.json'
 * ```
 * @example
 * No file
 * ```ts
 * findTsdocFile('C:/work/packages/api', 'C:/work'); // undefined
 * ```
 *
 * @param {string} projectDir The folder of the project config, as an absolute path.
 * @param {string} [root=projectDir] The last folder to look in.
 * @returns {string | undefined} The path of the file, or `undefined` when there is none.
 * @public
 */
export function findTsdocFile(projectDir: string, root: string = projectDir): string | undefined {
  const inside = relative(resolve(root), resolve(projectDir));
  const last = inside.startsWith('..') || isAbsolute(inside) ? resolve(projectDir) : resolve(root);
  for (let folder = resolve(projectDir); ; folder = dirname(folder)) {
    const path = join(folder, TSDOC_FILE);
    if (existsSync(path)) {
      return path;
    }
    if (folder === last || folder === dirname(folder)) {
      return undefined;
    }
  }
}
