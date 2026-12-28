/**
 * @fileoverview
 * @summary The I/O of the icons: it reads the SVG files and the license of the default set.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/**
 * @summary Returns the folder of the installed `@jetbrains/icons` package.
 * @returns {string} The folder.
 */
export function defaultIconFolder(): string {
  return dirname(createRequire(import.meta.url).resolve('@jetbrains/icons/package.json'));
}

/**
 * @summary Reads the file of an icon.
 * @param {string} path The path of the file.
 * @returns {string | undefined} The text of the file, or `undefined` when there is no file.
 */
export function readIconFile(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

/**
 * @summary Reads the license of the default icons. Apache-2.0 requires a copy with the files.
 * @param {string} folder The folder of the default icons.
 * @returns {string} The text of the license.
 */
export function readIconLicense(folder: string): string {
  return readFileSync(join(folder, 'LICENSE.txt'), 'utf8');
}
