/**
 * @fileoverview
 * @summary The I/O that more than one module of the package needs: the text files of a framework project.
 * @description
 * The templates and the files of the package itself are in the I/O file of their module.
 * @author MathAid
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * @summary Reads a text file that can be missing.
 * @param {string} path The path.
 * @returns {string | undefined} The text, or `undefined` when there is no file.
 */
export function readTextFile(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

/**
 * @summary Writes a text file, and makes its folder when it is not there.
 * @param {string} path The path.
 * @param {string} text The text.
 */
export function writeTextFile(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/**
 * @summary Removes a file.
 * @param {string} path The path. The file must be there.
 */
export function removeFile(path: string): void {
  rmSync(path);
}
