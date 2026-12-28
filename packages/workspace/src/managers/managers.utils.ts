/**
 * @fileoverview
 * @summary The helpers of the package managers.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { dirname } from 'node:path';

/**
 * @summary Tells if a value is a plain object.
 * @param {unknown} value The value to examine.
 * @returns {boolean} `true` when `value` is an object that is not an array or `null`.
 */
export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @summary Reads the `packages` list of a `pnpm-workspace.yaml` file.
 *
 * @description
 * The function reads only the `packages` key, in the block form (`- 'packages/*'` on its
 * own line) or the flow form (`packages: ['a', 'b']`). It removes quotes and comments. It
 * does not read other YAML.
 *
 * @example
 * Example 1: The block form
 * ```ts
 * readPnpmPackages("packages:\n  - 'packages/*'\n  - apps/*  # apps\n"); // ['packages/*', 'apps/*']
 * ```
 *
 * @example
 * Example 2: The flow form
 * ```ts
 * readPnpmPackages("packages: ['packages/*', \"!**\/test/**\"]"); // ['packages/*', '!**\/test/**']
 * ```
 *
 * @param {string} text The text of the file.
 * @returns {string[]} The globs.
 *
 * @public
 */
export function readPnpmPackages(text: string): string[] {
  const unquote = (value: string): string =>
    value
      .replace(/\s+#.*$/, '')
      .trim()
      .replace(/^(['"])(.*)\1$/, '$2');
  const flow = /^packages:\s*\[(.*)\]\s*(?:#.*)?$/m.exec(text);
  if (flow !== null) {
    return (flow[1] as string)
      .split(',')
      .map(unquote)
      .filter((value) => value !== '');
  }
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => /^packages:\s*(?:#.*)?$/.test(line));
  if (start < 0) {
    return [];
  }
  const globs: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) {
      break;
    }
    const item = /^\s+-\s*(.+)$/.exec(line);
    if (item !== null) {
      globs.push(unquote(item[1] as string));
    }
  }
  return globs;
}

/**
 * @summary Reads the `workspaces` field of `package.json`: an array, or an object with `packages`.
 * @param {unknown} manifest The parsed `package.json`.
 * @returns {string[] | undefined} The globs, or `undefined` when there is no `workspaces` field.
 */
export function workspacesOf(manifest: unknown): string[] | undefined {
  if (!isRecord(manifest)) {
    return undefined;
  }
  const field = manifest['workspaces'];
  const list = Array.isArray(field) ? field : isRecord(field) ? field['packages'] : undefined;
  return Array.isArray(list)
    ? list.filter((glob): glob is string => typeof glob === 'string')
    : undefined;
}

/**
 * @summary Returns the folders of the `references` of a `tsconfig.json`.
 * @param {unknown} config The content of the file, or `undefined` when there is none.
 * @returns {string[]} The folders, relative to the root. A path to a config file gives its folder.
 */
export function referenceFolders(config: unknown): string[] {
  const references =
    isRecord(config) && Array.isArray(config['references']) ? config['references'] : [];
  return references
    .map((reference) =>
      isRecord(reference) && typeof reference['path'] === 'string' ? reference['path'] : undefined,
    )
    .filter((path): path is string => path !== undefined)
    .map((path) =>
      (path.endsWith('.json') ? dirname(path) : path).replace(/^\.\//, '').replace(/\/+$/, ''),
    );
}
