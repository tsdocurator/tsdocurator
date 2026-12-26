/**
 * @fileoverview
 * @summary The built-in workspace hooks: pnpm, npm, Yarn 1, Yarn 2 and later, Bun, TypeScript project references, and a single package.
 * @description
 * Each built-in package manager is a {@linkcode IWorkspaceHook}, the same shape that a
 * workspace plugin gives (P-023 in `docs/PROPOSALS.md`). `discoverWorkspace` asks the
 * plugins first, then these hooks in this order:
 *
 * ```text
 *   pnpm-workspace.yaml? --> pnpm
 *   package.json "workspaces"? --> yarn-berry | yarn-classic | bun | npm  (packageManager field, then lock files)
 *   tsconfig.json "references"? --> typescript
 *   package.json? --> none (one package at the root)
 * ```
 *
 * @example
 * Find the layout of a root with the built-in hooks
 * ```ts
 * for (const hook of BUILT_IN_WORKSPACES) {
 *   const layout = hook.detect(root);
 *   if (layout !== undefined) return layout;
 * }
 * ```
 * @author MathAid
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { IWorkspaceHook, IWorkspaceLayout } from '@tsdocurator/core/plugin';

/**
 * @summary Reads a JSON file, or returns `undefined` when it is missing or not valid.
 * @description Comments and trailing commas are removed first, so a `tsconfig.json` reads too.
 * @param {string} path The path of the file.
 * @returns {unknown} The parsed value, or `undefined`.
 */
export function readJson(path: string): unknown {
  if (!existsSync(path)) {
    return undefined;
  }
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    try {
      // tsconfig.json can have comments and trailing commas.
      const text = readFileSync(path, 'utf8')
        .replace(
          /("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
          (_match, string?: string) => string ?? '',
        )
        .replace(/,(\s*[}\]])/g, '$1');
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  }
}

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
function workspacesOf(manifest: unknown): string[] | undefined {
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
 * @summary Finds the package manager of a root with a `workspaces` field.
 * @description
 * The `packageManager` field decides first. Then the lock files: a `yarn.lock` with
 * `__metadata` is Yarn 2 or later, another `yarn.lock` is Yarn 1, `.yarnrc.yml` is Yarn 2
 * or later, `bun.lock` or `bun.lockb` is Bun. Else npm.
 * @param {string} root The root folder.
 * @param {unknown} manifest The parsed `package.json`.
 * @returns {string} The package manager.
 */
function managerOf(root: string, manifest: unknown): string {
  const field =
    isRecord(manifest) && typeof manifest['packageManager'] === 'string'
      ? manifest['packageManager']
      : '';
  const match = /^(pnpm|yarn|bun|npm)@(\d+)/.exec(field);
  if (match !== null) {
    if (match[1] === 'yarn') {
      return match[2] === '1' ? 'yarn-classic' : 'yarn-berry';
    }
    return match[1] as string;
  }
  if (existsSync(join(root, 'yarn.lock'))) {
    return readFileSync(join(root, 'yarn.lock'), 'utf8').includes('__metadata:')
      ? 'yarn-berry'
      : 'yarn-classic';
  }
  if (existsSync(join(root, '.yarnrc.yml'))) {
    return 'yarn-berry';
  }
  if (existsSync(join(root, 'bun.lock')) || existsSync(join(root, 'bun.lockb'))) {
    return 'bun';
  }
  return 'npm';
}

/**
 * @summary The pnpm hook: a `pnpm-workspace.yaml` file at the root.
 * @type {IWorkspaceHook}
 */
const PNPM: IWorkspaceHook = {
  /** Reads the `packages` globs of `pnpm-workspace.yaml`. */
  detect: (root) => {
    const file = join(root, 'pnpm-workspace.yaml');
    return existsSync(file)
      ? { manager: 'pnpm', patterns: readPnpmPackages(readFileSync(file, 'utf8')) }
      : undefined;
  },
};

/**
 * @summary The hook of npm, Yarn and Bun: a `workspaces` field in the root `package.json`.
 * @type {IWorkspaceHook}
 */
const WORKSPACES_FIELD: IWorkspaceHook = {
  /** Reads the `workspaces` globs and finds the package manager. */
  detect: (root) => {
    const manifest = readJson(join(root, 'package.json'));
    const patterns = workspacesOf(manifest);
    return patterns === undefined ? undefined : { manager: managerOf(root, manifest), patterns };
  },
};

/**
 * @summary The hook of TypeScript project references: a root `tsconfig.json` with `references` and no package manager workspace.
 * @type {IWorkspaceHook}
 */
const PROJECT_REFERENCES: IWorkspaceHook = {
  /** Reads the folders of the `references` paths. */
  detect: (root) => {
    const config = readJson(join(root, 'tsconfig.json'));
    const references =
      isRecord(config) && Array.isArray(config['references']) ? config['references'] : [];
    const patterns = references
      .map((reference) =>
        isRecord(reference) && typeof reference['path'] === 'string'
          ? reference['path']
          : undefined,
      )
      .filter((path): path is string => path !== undefined)
      .map((path) =>
        (path.endsWith('.json') ? dirname(path) : path).replace(/^\.\//, '').replace(/\/+$/, ''),
      );
    return patterns.length === 0 ? undefined : { manager: 'typescript', patterns };
  },
};

/**
 * @summary The hook of one package at the root, with no workspace.
 * @type {IWorkspaceHook}
 */
const SINGLE_PACKAGE: IWorkspaceHook = {
  /** Returns the root itself when it has a `package.json`. */
  detect: (root): IWorkspaceLayout | undefined =>
    existsSync(join(root, 'package.json')) ? { manager: 'none', patterns: ['.'] } : undefined,
};

/**
 * @summary The built-in workspace hooks, in the order that `discoverWorkspace` asks them.
 * @description pnpm, then npm, Yarn and Bun, then TypeScript project references, then one package.
 * @type {readonly IWorkspaceHook[]}
 * @public
 */
export const BUILT_IN_WORKSPACES: readonly IWorkspaceHook[] = [
  PNPM,
  WORKSPACES_FIELD,
  PROJECT_REFERENCES,
  SINGLE_PACKAGE,
];
