/**
 * @fileoverview
 * @summary The I/O of the globs of a workspace: the folders on the disk.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { MANIFEST } from '../managers/managers.const.ts';

/**
 * @summary Says if a folder is a package: it has a `package.json`.
 * @param {string} folder The path of the folder.
 * @returns {boolean} `true` when the file exists.
 */
export function isPackageFolder(folder: string): boolean {
  return existsSync(join(folder, MANIFEST));
}

/**
 * @summary Returns the names of the folders in a folder.
 * @param {string} folder The path of the folder.
 * @returns {string[]} The names. The list is empty when the folder cannot be read.
 */
export function childFolders(folder: string): string[] {
  try {
    return readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}
