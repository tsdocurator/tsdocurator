/**
 * @fileoverview
 * @summary The I/O of a new framework project: the check of its folder.
 * @description
 * `app.io.ts` writes the files.
 * @author MathAid
 */

import { existsSync, readdirSync } from 'node:fs';

/**
 * @summary Says if a folder has something in it.
 * @param {string} folder The path. It can be missing.
 * @returns {boolean} `true` when the folder is there and is not empty.
 */
export function isFolderInUse(folder: string): boolean {
  return existsSync(folder) && readdirSync(folder).length > 0;
}
