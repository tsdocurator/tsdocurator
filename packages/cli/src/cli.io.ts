/**
 * @fileoverview
 * @summary The effects that more than one module of the package needs: the files, git, and the process.
 * @description
 * Each function is thin, so a decision that needs a test is in another file.
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import type { IGitResult } from './cli.types.ts';

/**
 * @summary Runs git in a folder.
 * @param {string} folder The folder.
 * @param {readonly string[]} args The arguments.
 * @returns {IGitResult} The result. A computer with no git gives `ok: false`.
 * @internal
 */
export function git(folder: string, args: readonly string[]): IGitResult {
  const result = spawnSync('git', ['--no-pager', ...args], {
    cwd: folder,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  });
  return {
    ok: result.status === 0,
    text: (result.stdout ?? '').trimEnd(),
    error: (result.stderr ?? result.error?.message ?? '').trim(),
  };
}

/**
 * @summary Tells if a file or a folder is there.
 * @param {string} path The path.
 * @returns {boolean} `true` when it is there.
 * @internal
 */
export function isThere(path: string): boolean {
  return existsSync(path);
}

/**
 * @summary Tells if a folder is there and has files.
 * @param {string} path The path of the folder.
 * @returns {boolean} `true` when the folder has a file or a folder.
 * @internal
 */
export function hasFiles(path: string): boolean {
  return existsSync(path) && readdirSync(path).length > 0;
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
 * @summary Writes a text file, and makes its folder when there is none.
 * @param {string} path The path of the file.
 * @param {string} text The text.
 * @internal
 */
export function writeText(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/**
 * @summary Returns the folder where the user started the command.
 * @returns {string} The absolute path.
 * @internal
 */
export function startFolder(): string {
  return process.cwd();
}

/**
 * @summary Returns the variables of the environment.
 * @returns {NodeJS.ProcessEnv} The variables.
 * @internal
 */
export function environment(): NodeJS.ProcessEnv {
  return process.env;
}
