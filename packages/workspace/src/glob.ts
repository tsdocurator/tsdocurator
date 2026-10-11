/**
 * @fileoverview
 * @summary Matches workspace globs, such as `packages/*` and `!**\/test/**`, and finds the folders they name.
 * @description
 * Workspace globs name the folders of the projects (in `pnpm-workspace.yaml` or in the
 * `workspaces` field of `package.json`). This file supports the forms that workspaces use:
 *
 * | Glob part | Matches                                   |
 * | --------- | ----------------------------------------- |
 * | `*`       | Any characters in one folder name         |
 * | `?`       | One character in one folder name          |
 * | `**`      | Any number of folders, also none          |
 * | `!` first | Excludes the folders that the rest matches |
 *
 * The search skips `node_modules`, `.git` and other folders whose names start with `.`.
 *
 * @example
 * Find the project folders of a pnpm workspace
 * ```ts
 * expandWorkspaceGlobs('/repo', ['packages/*', 'apps/*', '!**\/fixtures/**']);
 * // ['apps/web', 'packages/core']
 * ```
 * @author MathAid
 */

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @summary The deepest folder level that a `**` glob searches.
 * @description The limit keeps a search in a large repository short.
 * @type {number}
 */
const MAX_DEPTH = 8;

/**
 * @summary Turns a workspace glob into a regular expression for a folder path.
 *
 * @description
 * The path is relative to the root, with `/` separators and no `/` at the start or the
 * end. A `./` at the start of the glob and a `/` at its end are removed first.
 *
 * @example
 * Example 1: One level
 * ```ts
 * globToRegExp('packages/*').test('packages/core'); // true
 * globToRegExp('packages/*').test('packages/core/sub'); // false
 * ```
 *
 * @example
 * Example 2: Any depth
 * ```ts
 * globToRegExp('**\/fixtures/**').test('a/fixtures/b/c'); // true
 * ```
 *
 * @param {string} glob The glob, without a `!` at the start.
 * @returns {RegExp} A regular expression that matches the whole path.
 *
 * @public
 */
export function globToRegExp(glob: string): RegExp {
  const clean = glob.replace(/^\.\//, '').replace(/\/+$/, '');
  let pattern = '';
  const parts = clean.split('/');
  parts.forEach((part, index) => {
    const last = index === parts.length - 1;
    if (part === '**') {
      // "**" matches any number of folders, so the separator after it is optional.
      pattern += last ? '.*' : '(?:.*/)?';
      return;
    }
    pattern += part
      .split('')
      .map((char) =>
        char === '*' ? '[^/]*' : char === '?' ? '[^/]' : char.replace(/[.+^${}()|[\]\\]/g, '\\$&'),
      )
      .join('');
    if (!last) {
      pattern += '/';
    }
  });
  return new RegExp(`^${pattern}$`);
}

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
    if (existsSync(join(root, 'package.json'))) {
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
    let entries;
    try {
      entries = readdirSync(join(root, dir), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name === 'node_modules' || entry.name.startsWith('.')) {
        continue;
      }
      const path = dir === '' ? entry.name : `${dir}/${entry.name}`;
      if (
        patterns.some((pattern) => pattern.test(path)) &&
        !exclude.some((pattern) => pattern.test(path)) &&
        existsSync(join(root, path, 'package.json'))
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
