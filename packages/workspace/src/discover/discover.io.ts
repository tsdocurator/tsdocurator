/**
 * @fileoverview
 * @summary The I/O of the discovery of projects.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { CONFIG_NAMES } from './discover.const.ts';

/**
 * @summary Finds the config of a project: in its folder, else in the nearest parent folder up to the root.
 * @param {string} root The root folder of the workspace.
 * @param {string} dir The project folder, relative to the root.
 * @returns {string | undefined} The config path relative to the root, or `undefined`.
 */
export function findConfig(root: string, dir: string): string | undefined {
  let current = dir;
  for (;;) {
    for (const name of CONFIG_NAMES) {
      const path = current === '' ? name : `${current}/${name}`;
      if (existsSync(join(root, path))) {
        return path;
      }
    }
    if (current === '') {
      return undefined;
    }
    const slash = current.lastIndexOf('/');
    current = slash < 0 ? '' : current.slice(0, slash);
  }
}

/**
 * @summary Returns the real path of a workspace root, so it matches the file names that TypeScript reports.
 * @description On Windows, a short name such as `ZBOOK1~1` and its long name do not match.
 * @param {string} root The path of the root.
 * @returns {string} The real path, or the absolute path when nothing is there.
 */
export function realRoot(root: string): string {
  const absolute = resolve(root);
  return existsSync(absolute) ? realpathSync.native(absolute) : absolute;
}

/**
 * @summary Reads the `nodeLinker` of Yarn 2 and later.
 * @param {string} root The root folder of the workspace.
 * @returns {string} The value in `.yarnrc.yml`, or `pnp`, the default of Yarn.
 */
export function yarnLinker(root: string): string {
  const file = join(root, '.yarnrc.yml');
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  return /^nodeLinker:\s*["']?([\w-]+)/m.exec(text)?.[1] ?? 'pnp';
}
