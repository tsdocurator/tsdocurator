/**
 * @fileoverview
 * @summary The I/O of the package managers.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { IWorkspaceLayout } from '@tsdocurator/core/plugin';

import { MANAGER, MANIFEST } from './managers.const.ts';
import { isRecord, readPnpmPackages, referenceFolders, workspacesOf } from './managers.utils.ts';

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
 * @summary Finds the package manager of a root with a `workspaces` field.
 * @description
 * The `packageManager` field decides first. Then the lock files decide. A `yarn.lock` with
 * `__metadata` is Yarn 2 or later, and another `yarn.lock` is Yarn 1. `.yarnrc.yml` is Yarn 2 or
 * later. `bun.lock` or `bun.lockb` is Bun. In all other cases, the result is npm.
 * @param {string} root The root folder.
 * @param {unknown} manifest The parsed `package.json`.
 * @returns {string} The package manager.
 */
export function managerOf(root: string, manifest: unknown): string {
  const field =
    isRecord(manifest) && typeof manifest['packageManager'] === 'string'
      ? manifest['packageManager']
      : '';
  const match = /^(pnpm|yarn|bun|npm)@(\d+)/.exec(field);
  if (match !== null) {
    if (match[1] === 'yarn') {
      return match[2] === '1' ? MANAGER.YARN_CLASSIC : MANAGER.YARN_BERRY;
    }
    return match[1] as string;
  }
  if (existsSync(join(root, 'yarn.lock'))) {
    return readFileSync(join(root, 'yarn.lock'), 'utf8').includes('__metadata:')
      ? MANAGER.YARN_BERRY
      : MANAGER.YARN_CLASSIC;
  }
  if (existsSync(join(root, '.yarnrc.yml'))) {
    return MANAGER.YARN_BERRY;
  }
  if (existsSync(join(root, 'bun.lock')) || existsSync(join(root, 'bun.lockb'))) {
    return MANAGER.BUN;
  }
  return MANAGER.NPM;
}

/**
 * @summary Finds a pnpm workspace: a `pnpm-workspace.yaml` file at the root.
 * @param {string} root The root folder.
 * @returns {IWorkspaceLayout | undefined} The `packages` globs of the file, or `undefined`.
 */
export function detectPnpm(root: string): IWorkspaceLayout | undefined {
  const file = join(root, 'pnpm-workspace.yaml');
  return existsSync(file)
    ? { manager: MANAGER.PNPM, patterns: readPnpmPackages(readFileSync(file, 'utf8')) }
    : undefined;
}

/**
 * @summary Finds a workspace of npm, Yarn or Bun: a `workspaces` field in the root `package.json`.
 * @param {string} root The root folder.
 * @returns {IWorkspaceLayout | undefined} The globs of the field and the package manager, or `undefined`.
 */
export function detectWorkspacesField(root: string): IWorkspaceLayout | undefined {
  const manifest = readJson(join(root, MANIFEST));
  const patterns = workspacesOf(manifest);
  return patterns === undefined ? undefined : { manager: managerOf(root, manifest), patterns };
}

/**
 * @summary Finds TypeScript project references: a root `tsconfig.json` with `references`.
 * @param {string} root The root folder.
 * @returns {IWorkspaceLayout | undefined} The folders of the references, or `undefined`.
 */
export function detectReferences(root: string): IWorkspaceLayout | undefined {
  const patterns = referenceFolders(readJson(join(root, 'tsconfig.json')));
  return patterns.length === 0 ? undefined : { manager: MANAGER.TYPESCRIPT, patterns };
}

/**
 * @summary Finds one package at the root, with no workspace.
 * @param {string} root The root folder.
 * @returns {IWorkspaceLayout | undefined} The root itself, or `undefined` when it has no `package.json`.
 */
export function detectPackage(root: string): IWorkspaceLayout | undefined {
  return existsSync(join(root, MANIFEST)) ? { manager: MANAGER.NONE, patterns: ['.'] } : undefined;
}
