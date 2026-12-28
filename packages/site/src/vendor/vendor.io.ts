/**
 * @fileoverview
 * @summary The I/O of the copy of WebKrnl.
 * @description
 * Only this file of the module looks for a package on the disk.
 * @author MathAid
 */

import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';

/**
 * @summary Lists the `node_modules` folders where Node.js looks for a package, from the nearest one.
 * @param {string} name The name of the package.
 * @returns {readonly string[]} The folders. Some of them can be missing.
 */
export function packagePlaces(name: string): readonly string[] {
  return createRequire(import.meta.url).resolve.paths(name) ?? [];
}

/**
 * @summary Follows the links in a path.
 * @param {string} path The path.
 * @returns {string} The path with no links.
 * @throws {Error} When there is nothing at the path.
 */
export function realPath(path: string): string {
  return realpathSync(path);
}
