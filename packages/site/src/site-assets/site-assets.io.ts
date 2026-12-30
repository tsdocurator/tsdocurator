/**
 * @fileoverview
 * @summary Reads the assets of the package.
 * @description
 * Only this file of the module reads files.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dataFileName, folderEntries } from '@tsdocurator/workspace';

/**
 * @summary The folder of the static assets of the package.
 * @type {string}
 */
export const ASSETS = fileURLToPath(new URL('../../assets/', import.meta.url));

/**
 * @summary Reads every file under a folder, with paths relative to a base folder.
 * @param {string} folder The folder.
 * @param {string} base The base folder of the paths.
 * @returns {Array<[string, string]>} The paths, with `/` separators, and the contents. A path has the name of the file on the site.
 */
export function readTree(folder: string, base: string): Array<[string, string]> {
  return folderEntries(folder).flatMap((entry): Array<[string, string]> => {
    const path = join(folder, entry.name);
    return entry.isDirectory()
      ? readTree(path, base)
      : [[dataFileName(relative(base, path).split('\\').join('/')), readFileSync(path, 'utf8')]];
  });
}
