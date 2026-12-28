/**
 * @fileoverview
 * @summary The I/O that more than one module of the package needs.
 * @description
 * TypeScript reports the real path of a file, so the package compares only real paths.
 * @author MathAid
 */

import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

/**
 * @summary The real path of a file or a folder, so it matches the file names that TypeScript reports.
 * @param {string} path The path, relative to the working folder or absolute.
 * @returns {string} The real path, or the absolute path when nothing is there.
 */
export function realPath(path: string): string {
  const absolute = resolve(path);
  return existsSync(absolute) ? realpathSync.native(absolute) : absolute;
}

/**
 * @summary Finds a module as Node.js does, from a folder.
 * @param {string} folder The folder to start from.
 * @param {string} request The name of a package, or a path.
 * @returns {string | undefined} The path of the file, or `undefined` when nothing resolves.
 */
export function resolveModule(folder: string, request: string): string | undefined {
  try {
    return createRequire(join(resolve(folder), 'package.json')).resolve(request);
  } catch {
    return undefined;
  }
}

/**
 * @summary Loads a CommonJS module, such as the TypeScript of a project.
 * @param {string} path The absolute path of the file.
 * @returns {unknown} What the module exports.
 */
export function loadModule(path: string): unknown {
  return createRequire(path)(path);
}
