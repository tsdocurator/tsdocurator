/**
 * @fileoverview
 * @summary The I/O of the search for Node.js.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';
import { ANSWER_MS, QUESTION } from './node.const.ts';

/**
 * @summary Asks a program whether `--permission` takes its rights away.
 * @param {string} file The path of the program.
 * @returns {Promise<boolean>} `true` when it does.
 */
export function obeysPermission(file: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(
      file,
      ['--permission', '--no-warnings', '-e', QUESTION],
      { timeout: ANSWER_MS, windowsHide: true },
      (error, stdout) => resolve(error === null && stdout === 'false,false,false'),
    );
  });
}

/**
 * @summary Returns the program that runs this code.
 * @returns {string} The path of Node.js, or of another runtime.
 */
export function ownRuntime(): string {
  return process.execPath;
}

/**
 * @summary Returns the folders with programs of this computer.
 * @returns {string} The value of `PATH`.
 */
export function programPath(): string {
  return process.env['PATH'] ?? '';
}

/**
 * @summary Finds the files with the name of Node.js.
 * @param {string} own The path to try first.
 * @param {string} path The folders to look in, in the form of `PATH`.
 * @returns {string[]} The files that are there, each one time.
 */
export function nodeFiles(own: string, path: string): string[] {
  const name = process.platform === 'win32' ? 'node.exe' : 'node';
  // A relative folder on PATH depends on the working folder, so it is not a safe place.
  const others = path
    .split(delimiter)
    .filter((folder) => isAbsolute(folder))
    .map((folder) => join(folder, name));
  return [...new Set([own, ...others])].filter((file) => existsSync(file));
}
