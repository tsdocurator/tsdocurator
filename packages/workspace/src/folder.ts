/**
 * @fileoverview
 * @summary Reads a folder in one order on every runtime and every file system.
 * @author MathAid
 */

import { readdirSync, type Dirent } from 'node:fs';

/**
 * @summary Returns the entries of a folder, sorted by name.
 *
 * @description
 * Node.js sorts the names on Linux, and Windows gives them in the order of its file system.
 * Bun gives them in the order of the disk. The ids of examples and the order of versions come
 * from this list, so a docs site needs one order for all.
 *
 * @example
 * Example 1: The folders inside a folder
 * ```ts
 * folderEntries('packages').filter((entry) => entry.isDirectory()).map((entry) => entry.name);
 * // ['cli', 'core', 'site']
 * ```
 *
 * @example
 * Example 2: A folder that can be missing
 * ```ts
 * existsSync(folder) ? folderEntries(folder) : [];
 * ```
 *
 * @param {string} folder The path of the folder.
 * @returns {Dirent[]} The entries.
 *
 * @throws {Error} When the folder cannot be read.
 *
 * @public
 */
export function folderEntries(folder: string): Dirent[] {
  return readdirSync(folder, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
}
