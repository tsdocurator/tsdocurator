/**
 * @fileoverview
 * @summary The I/O of the output folder.
 * @description
 * Only this file of the module changes files. The checks are in the main file.
 * @author MathAid
 */

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * @summary Lists the names in a folder.
 * @param {string} folder The folder. It can be missing.
 * @returns {readonly string[]} The names of the files and the folders.
 */
export function namesIn(folder: string): readonly string[] {
  return existsSync(folder) ? readdirSync(folder) : [];
}

/**
 * @summary Removes the files under a folder that a new build does not have, and the folders that are empty after that.
 * @param {string} folder The folder. It can be missing.
 * @param {ReadonlySet<string>} keep The absolute paths of the files of the new build.
 * @returns {boolean} `true` when nothing is left in the folder.
 */
export function removeOthers(folder: string, keep: ReadonlySet<string>): boolean {
  if (!existsSync(folder)) {
    return true;
  }
  let left = 0;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory() ? !removeOthers(path, keep) : keep.has(path)) {
      left += 1;
    } else if (!entry.isDirectory()) {
      rmSync(path, { force: true });
    }
  }
  if (left === 0) {
    rmdirSync(folder);
  }
  return left === 0;
}

/**
 * @summary Writes a text file when its text is not the same as before, and makes its folder.
 * @param {string} path The path of the file.
 * @param {string} text The text.
 */
export function writeChanged(path: string, text: string): void {
  let old: string | undefined;
  try {
    old = readFileSync(path, 'utf8');
  } catch {
    // There is no file yet.
  }
  if (old !== text) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
}

/**
 * @summary Copies a file, and makes the folder of the copy.
 * @param {string} source The path of the file.
 * @param {string} target The path of the copy.
 */
export function copyTo(source: string, target: string): void {
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
}
