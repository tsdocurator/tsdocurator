/**
 * @fileoverview
 * @summary Matches workspace globs, such as `packages/*` and `!**\/test/**`, and finds the folders they name.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join } from 'node:path';

import { childFolders, isPackageFolder } from './glob.io.ts';
import { globToRegExp } from './glob.utils.ts';

/**
 * @summary The deepest folder level that a `**` glob searches.
 * @description The limit keeps a search in a large repository short.
 * @type {number}
 */
const MAX_DEPTH = 8;

/**
 * @summary Finds the folders with a `package.json` that workspace globs name.
 *
 * @description
 * The function walks the folders under `root` and keeps each one whose path matches a
 * glob with no `!` and matches no glob with a `!`, and that has a `package.json`. It
 * returns the paths relative to `root`, with `/` separators, sorted. The glob `.` or an
 * empty glob names the root itself, which gives the path `''`.
 *
 * @example
 * Example 1: Libraries and applications
 * ```ts
 * expandWorkspaceGlobs(root, ['packages/*', 'apps/*']); // ['apps/web', 'packages/core', 'packages/ui']
 * ```
 *
 * @example
 * Example 2: The root of a single package
 * ```ts
 * expandWorkspaceGlobs(root, ['.']); // ['']
 * ```
 *
 * @param {string} root The root folder of the workspace.
 * @param {readonly string[]} globs The workspace globs.
 * @returns {string[]} The project folders, relative to `root`.
 *
 * @public
 */
export function expandWorkspaceGlobs(root: string, globs: readonly string[]): string[] {
  const include = globs.filter((glob) => !glob.startsWith('!'));
  const exclude = globs
    .filter((glob) => glob.startsWith('!'))
    .map((glob) => globToRegExp(glob.slice(1)));
  const found = new Set<string>();
  if (include.some((glob) => glob === '.' || glob === '' || glob === './')) {
    if (isPackageFolder(root)) {
      found.add('');
    }
  }
  const patterns = include
    .filter((glob) => glob !== '.' && glob !== '' && glob !== './')
    .map(globToRegExp);
  const depth = Math.min(
    MAX_DEPTH,
    Math.max(
      0,
      ...include.map((glob) =>
        glob.includes('**') ? MAX_DEPTH : glob.replace(/\/+$/, '').split('/').length,
      ),
    ),
  );
  const walk = (dir: string, level: number): void => {
    if (level > depth) {
      return;
    }
    for (const name of childFolders(join(root, dir))) {
      if (name === 'node_modules' || name.startsWith('.')) {
        continue;
      }
      const path = dir === '' ? name : `${dir}/${name}`;
      if (
        patterns.some((pattern) => pattern.test(path)) &&
        !exclude.some((pattern) => pattern.test(path)) &&
        isPackageFolder(join(root, path))
      ) {
        found.add(path);
      }
      walk(path, level + 1);
    }
  };
  if (patterns.length > 0) {
    walk('', 1);
  }
  return [...found].sort();
}
