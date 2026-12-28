/**
 * @fileoverview
 * @summary Reads a folder in one order on every runtime and every file system.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { existsSync, readdirSync, type Dirent } from 'node:fs';
import { join } from 'node:path';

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

/**
 * @summary The file that marks a framework project of tsdocurator, relative to its folder.
 * @type {string}
 * @public
 */
export const APP_FILE = '.tsdocurator/app.json';

/**
 * @summary Tells if a folder is a framework project that `tsdocurator create-app` made.
 *
 * @description
 * Such a project shows the docs, so it is not a part of them. Without this check, its generated
 * files would come back into the docs with the next build.
 *
 * @example
 * Example 1: Leave the app out of a list of projects
 * ```ts
 * folders.filter((folder) => !isAppProject(folder));
 * ```
 *
 * @example
 * Example 2: Check the folder of an option
 * ```ts
 * if (!isAppProject(app)) throw new Error(`${app} is not a framework project.`);
 * ```
 *
 * @param {string} folder The path of the folder.
 * @returns {boolean} `true` for a framework project.
 *
 * @public
 */
export function isAppProject(folder: string): boolean {
  return existsSync(join(folder, APP_FILE));
}
