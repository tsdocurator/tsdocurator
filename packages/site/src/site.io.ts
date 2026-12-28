/**
 * @fileoverview
 * @summary The file access that more than one module of the package uses.
 * @description
 * Each function does one thing. The decisions are in the modules.
 * @author MathAid
 */

import { existsSync, readFileSync } from 'node:fs';

/**
 * @summary Tells if a file or a folder is there.
 * @param {string | URL} path The path or the address.
 * @returns {boolean} `true` when it is there.
 * @internal
 */
export function isThere(path: string | URL): boolean {
  return existsSync(path);
}

/**
 * @summary Reads a text file.
 * @param {string | URL} path The path or the address of the file.
 * @returns {string} The text, as it is in the file.
 * @throws {Error} When the file cannot be read.
 * @internal
 */
export function readText(path: string | URL): string {
  return readFileSync(path, 'utf8');
}

/**
 * @summary Reads the bytes of a file.
 * @param {string} path The path of the file.
 * @returns {Buffer} The bytes.
 * @throws {Error} When the file cannot be read.
 * @internal
 */
export function readBytes(path: string): Buffer {
  return readFileSync(path);
}
