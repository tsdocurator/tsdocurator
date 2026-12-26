/**
 * @fileoverview
 * @summary Helpers for the program tests: an installed copy of a fixture, and the TypeScript versions to test.
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @summary The folder of the program package. The test TypeScript versions resolve from here.
 * @type {string}
 */
export const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @summary The TypeScript versions that the extractor is tested on: the newest and the oldest.
 * @description Each entry is a package name that resolves from {@linkcode PACKAGE_DIR}.
 * @type {readonly string[]}
 */
export const TYPESCRIPTS: readonly string[] = ['typescript', 'typescript-5.8'];

/**
 * @summary An installed copy of a fixture.
 */
export interface IInstalledFixture {
  /** The folder of the copy. */
  readonly dir: string;
  /** Removes the copy. */
  readonly remove: () => void;
}

/**
 * @summary Copies a fixture to a temporary folder and installs it with pnpm.
 * @description
 * The fixtures have no external dependencies, so the install works offline. The caller
 * removes the copy with the returned function.
 * @param {string} name The name of the fixture folder.
 * @returns {IInstalledFixture} The folder of the copy and a function that removes it.
 * @throws {Error} When the install fails.
 */
export function installedFixture(name: string): IInstalledFixture {
  const parent = mkdtempSync(join(tmpdir(), 'tsdocurator-program-'));
  const dir = join(parent, name);
  cpSync(join(PACKAGE_DIR, '..', '..', 'fixtures', name), dir, { recursive: true });
  const result = spawnSync('pnpm install --offline', { cwd: dir, shell: true, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`pnpm install failed in ${dir}:\n${result.stdout}${result.stderr}`);
  }
  return { dir, remove: () => rmSync(parent, { recursive: true, force: true }) };
}
