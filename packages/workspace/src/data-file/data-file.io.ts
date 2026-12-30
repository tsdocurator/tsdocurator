/**
 * @fileoverview
 * @summary The I/O of the data files.
 * @description
 * Only this file of the module looks at the disk.
 * @author MathAid
 */

import { existsSync } from 'node:fs';

import { DATA_ENDING } from './data-file.const.ts';

/**
 * @summary Returns the path that a data file has on the disk.
 *
 * @example
 * Example 1: In the repository, and in the package on npm
 * ```ts
 * dataFilePath('assets/client.js'); // 'assets/client.js'
 * ```
 *
 * @example
 * Example 2: In the package on JSR
 * ```ts
 * dataFilePath('assets/client.js'); // 'assets/client.js.txt'
 * ```
 *
 * @param {string} path The path of the file, with its own name.
 * @returns {string} The path to read. It is the path as given when no form of the file is there, so
 * the error of the caller names the file.
 *
 * @public
 */
export function dataFilePath(path: string): string {
  const other = `${path}${DATA_ENDING}`;
  return !existsSync(path) && existsSync(other) ? other : path;
}
