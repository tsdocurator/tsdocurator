/**
 * @fileoverview
 * @summary The I/O of the generated zone.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dataFilePath } from '@tsdocurator/workspace';

import { MANIFEST } from './zone.const.ts';
import type { IManifest } from './zone.types.ts';

/** The folder of the client. The path is the same from `src` and from `dist`. */
export const ASSETS = fileURLToPath(new URL('../../assets/', import.meta.url));

/**
 * @summary Reads the manifest of a project.
 * @param {string} folder The folder of the code.
 * @returns {IManifest['files']} The hashes. Empty when there is no manifest, or no one can read it.
 */
export function readManifest(folder: string): IManifest['files'] {
  try {
    const { files } = JSON.parse(
      readFileSync(join(folder, MANIFEST), 'utf8'),
    ) as Partial<IManifest>;
    return files ?? {};
  } catch {
    return {};
  }
}

/**
 * @summary Writes the manifest.
 * @param {string} folder The folder of the code.
 * @param {ReadonlyMap<string, readonly string[]>} hashes The hashes of each file.
 * @returns {void}
 */
export function writeManifest(
  folder: string,
  hashes: ReadonlyMap<string, readonly string[]>,
): void {
  mkdirSync(folder, { recursive: true });
  const text = JSON.stringify(
    {
      format: 1,
      note: 'tsdocurator made this file. It has the hashes of the generated files.',
      files: Object.fromEntries(hashes),
    },
    null,
    2,
  );
  writeFileSync(join(folder, MANIFEST), `${text}\n`);
}

/**
 * @summary Reads a file that the package has for each framework project.
 * @param {string} name The name of the file in `assets`, such as `client.js`.
 * @returns {string} The text.
 */
export function readAsset(name: string): string {
  return readFileSync(dataFilePath(join(ASSETS, name)), 'utf8');
}
