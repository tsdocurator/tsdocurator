/**
 * @fileoverview
 * @summary The I/O of the fonts: it finds the installed font packages, and reads their text files.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/**
 * @summary Returns the folder of an installed font package.
 * @param {string} name The name of the package.
 * @returns {string} The folder.
 */
export function fontFolder(name: string): string {
  return dirname(createRequire(import.meta.url).resolve(`${name}/package.json`));
}

/**
 * @summary Reads a text file of a font package.
 * @param {string} folder The folder of the package.
 * @param {string} name The name of the file, such as `LICENSE`.
 * @returns {string} The text.
 */
export function readFontText(folder: string, name: string): string {
  return readFileSync(join(folder, name), 'utf8');
}

/**
 * @summary Reads the version of a font package.
 * @param {string} folder The folder of the package.
 * @returns {string} The version, such as `5.3.1`.
 */
export function readFontVersion(folder: string): string {
  const manifest = JSON.parse(readFontText(folder, 'package.json')) as {
    /** The version of the package. */
    readonly version: string;
  };
  return manifest.version;
}
