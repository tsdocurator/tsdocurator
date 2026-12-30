/**
 * @fileoverview
 * @summary A site with more than one version, for the tests and for `scripts/check-versions.ts`.
 * @description
 * {@linkcode buildVersionedSite} builds the pnpm fixture four times into one folder, and
 * changes its code in the middle:
 *
 * ```text
 *   first code  --> canary, 1.0.0 (en, fr, ar)
 *   second code --> canary again, 1.1.0 (en, fr)
 * ```
 *
 * In the second code, `limit` is in another package, and `RingBuffer` is gone.
 * @author MathAid
 */

import { createHash } from 'node:crypto';
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import type { IDocModel } from '@tsdocurator/core/model';
import {
  generateSite,
  LATEST,
  readVersions,
  writeSite,
  type IGenerateOptions,
} from '@tsdocurator/site';

import { createModel } from '../src/index.ts';
import { installedPnpmFixture, TYPESCRIPT_FROM, type IInstalledFixture } from './helpers.ts';

/**
 * @summary The result of {@linkcode buildVersionedSite}.
 */
export interface IVersionedSite {
  /** The installed copy of the fixture, with the second code. */
  readonly fixture: IInstalledFixture;
  /** The hash of the folder `1.0.0` before the build of `1.1.0`. */
  readonly before: string;
  /** The hash of the folder `1.0.0` after it. */
  readonly after: string;
}

/**
 * @summary Reads the text files under a folder.
 * @param {string} folder The folder.
 * @returns {Map<string, string>} The texts, by path with `/` separators.
 */
export function textTree(folder: string): Map<string, string> {
  return new Map(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
      .map((path) => [relative(folder, path).split('\\').join('/'), readFileSync(path, 'utf8')]),
  );
}

/**
 * @summary Hashes the files of a folder.
 * @param {string} folder The folder.
 * @returns {string} The SHA-256 of every path and text.
 */
export function folderHash(folder: string): string {
  return createHash('sha256')
    .update(JSON.stringify([...textTree(folder)]))
    .digest('hex');
}

/**
 * @summary Replaces a text of a file, and fails when the file does not have it.
 * @param {string} file The file.
 * @param {string} from The text.
 * @param {string} to The new text.
 * @returns {void}
 */
function replaceIn(file: string, from: string, to: string): void {
  const text = readFileSync(file, 'utf8');
  if (!text.includes(from)) {
    throw new Error(`${file} does not have "${from}".`);
  }
  writeFileSync(file, text.replace(from, to));
}

/**
 * @summary Builds the fixture with two versions and a channel into a folder.
 * @param {string} out The output folder. It is empty, or not there.
 * @returns {Promise<IVersionedSite>} The fixture, and the hashes of the old version.
 */
export async function buildVersionedSite(out: string): Promise<IVersionedSite> {
  const fixture = installedPnpmFixture();
  const modelNow = (): Promise<IDocModel> =>
    createModel(fixture.dir, {
      workers: 0,
      typescript: 'typescript',
      typescriptFrom: TYPESCRIPT_FROM,
    });
  const build = (model: IDocModel, options: IGenerateOptions): void => {
    const site = generateSite(model, { title: 'Fixture', ...options, versions: readVersions(out) });
    writeSite(site.files, out, {
      replace: [site.folder, LATEST],
      copies: new Map(
        [...site.copies].map(([path, source]) => [path, resolve(fixture.dir, source)] as const),
      ),
    });
  };
  const first = await modelNow();
  build(first, { version: '1.1.0-dev', channel: 'canary', date: '2026-01-10' });
  build(first, { version: '1.0.0', date: '2026-01-15', targets: ['fr', 'ar'] });
  const before = folderHash(join(out, '1.0.0'));

  const packages = join(fixture.dir, 'packages');
  replaceIn(
    join(packages, 'lib-barrels/src/index.ts'),
    "export { clamp as limit } from './utils/clamp.ts';",
    '',
  );
  replaceIn(
    join(packages, 'lib-barrels/src/collections/index.ts'),
    "export * from './ring-buffer.ts';",
    '',
  );
  appendFileSync(
    join(packages, 'lib-flat/src/math.ts'),
    `
/**
 * Keeps a number in its limits.
 * @since 1.1.0
 */
export function limit(value: number): number {
  return value;
}
`,
  );

  const second = await modelNow();
  build(second, { version: '1.1.0-dev', channel: 'canary', date: '2026-02-10' });
  build(second, { version: '1.1.0', date: '2026-02-15', targets: ['fr'] });
  return { fixture, before, after: folderHash(join(out, '1.0.0')) };
}
