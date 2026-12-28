/**
 * @fileoverview
 * @summary The I/O that more than one module of the package needs: the files of a workspace.
 * @description
 * The functions get an absolute path. The callers check the paths that come from a document.
 * @author MathAid
 */

import { existsSync, readFileSync, statSync } from 'node:fs';

/**
 * @summary Says if there is something at a path.
 * @param {string} path The path.
 * @returns {boolean} `true` for a file and for a folder.
 */
export function isThere(path: string): boolean {
  return existsSync(path);
}

/**
 * @summary Says if a path is a file.
 * @param {string} path The path.
 * @returns {boolean} `true` for a file, and `false` for a folder or nothing.
 */
export function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}

/**
 * @summary Says if a path is a folder.
 * @param {string} path The path.
 * @returns {boolean} `true` for a folder, and `false` for a file or nothing.
 */
export function isFolder(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

/**
 * @summary Reads a text file.
 * @param {string} path The path. The file must be there.
 * @returns {string} The text.
 */
export function readText(path: string): string {
  return readFileSync(path, 'utf8');
}
