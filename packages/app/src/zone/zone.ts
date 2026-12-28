/**
 * @fileoverview
 * @summary Writes the generated zone of a framework project, and nothing else (R-38).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join } from 'node:path';
import { type IGeneratedSite, type IVersionRecord, LATEST, writeSite } from '@tsdocurator/site';
import { folderEntries } from '@tsdocurator/workspace';
import { readTextFile, removeFile, writeTextFile } from '../app.io.ts';
import { CODE_FILES, CODE_FOLDER, DATA_FOLDER, HEADER, ROUTES_TYPES } from './zone.const.ts';
import { EditedZoneError } from './zone.error.ts';
import { readAsset, readManifest, writeManifest } from './zone.io.ts';
import type { IZoneOptions } from './zone.types.ts';
import { bootScript, hashOf, routesModule } from './zone.utils.ts';

/**
 * @summary Finds the generated files that the user changed.
 * @param {string} folder The folder of the code.
 * @param {Iterable<string>} next The names of the files that the build writes.
 * @returns {string[]} The names. A file with no hash in the manifest counts when the build would replace it.
 */
function changedFiles(folder: string, next: Iterable<string>): string[] {
  const known = readManifest(folder);
  return [...new Set([...Object.keys(known), ...next])].sort().filter((name) => {
    const text = readTextFile(join(folder, name));
    return text !== undefined && known[name]?.includes(hashOf(text)) !== true;
  });
}

/**
 * @summary Checks that the user did not change a generated file.
 *
 * @description
 * {@linkcode writeZone} does the same check. A command that works for a long time before it writes
 * calls this function first, so the user does not wait for a problem that is there already.
 *
 * @example
 * Example 1: Before a long build
 * ```ts
 * checkZone('/repo/docs-app');
 * ```
 *
 * @example
 * Example 2: Name the files
 * ```ts
 * try {
 *   checkZone(app);
 * } catch (error) {
 *   if (error instanceof EditedZoneError) console.error(error.files);
 * }
 * ```
 *
 * @param {string} app The folder of the project.
 * @returns {void}
 *
 * @throws {EditedZoneError} When the user changed a generated file.
 *
 * @public
 */
export function checkZone(app: string): void {
  const changed = changedFiles(join(app, CODE_FOLDER), CODE_FILES);
  if (changed.length > 0) {
    throw new EditedZoneError(changed.map((name) => `${CODE_FOLDER}/${name}`));
  }
}

/**
 * @summary Writes the generated zone of a framework project.
 *
 * @description
 * The function checks the generated code first. When the user changed a file, it throws and
 * writes nothing. Then it writes the data, with the rules of `writeSite`: the other versions
 * stay. The code is last. A file that did not change stays as it is, so a development server
 * does not load it again.
 *
 * @example
 * Example 1: Write the docs of a build
 * ```ts
 * const site = generateSite(model, { output: 'records', version: '1.0.0' });
 * writeZone(site, { app: '/repo/docs-app', copies: new Map() });
 * ```
 *
 * @example
 * Example 2: Find the files that the user changed
 * ```ts
 * try {
 *   writeZone(site, { app, copies });
 * } catch (error) {
 *   if (error instanceof EditedZoneError) console.error(error.files);
 * }
 * ```
 *
 * @param {IGeneratedSite} site The site, with `output: 'records'`.
 * @param {IZoneOptions} options The project, the files to copy, and the versions that it has.
 * @returns {number} The number of files of the build.
 *
 * @throws {EditedZoneError} When the user changed a generated file, and `isForced` is not set.
 * @throws {Error} When the folder of the data has files that tsdocurator did not make.
 *
 * @public
 */
export function writeZone(site: IGeneratedSite, options: IZoneOptions): number {
  const record = JSON.parse(
    site.files.get(`${site.folder}/data/version.json`) ?? 'null',
  ) as IVersionRecord;
  const records = [
    record,
    ...(options.versions ?? []).filter((each) => each.folder !== site.folder),
  ];
  const code = new Map<string, string>([
    ...['client.js', 'client.d.ts'].map((name) => [name, `${HEADER}${readAsset(name)}`] as const),
    ['routes.js', routesModule(records)] as const,
    ['routes.d.ts', `${HEADER}${ROUTES_TYPES}`] as const,
  ]);
  const folder = join(options.app, CODE_FOLDER);
  if (options.isForced !== true) {
    checkZone(options.app);
  }

  // The first script is last: until then, the app shows the pages of the build before (R-18).
  const files = new Map([
    ...site.files,
    ['boot.js', bootScript(records, readAsset('boot.js'))] as const,
  ]);
  const count = writeSite(files, join(options.app, DATA_FOLDER), {
    replace: [site.folder, LATEST],
    copies: options.copies,
  });

  const before = readManifest(folder);
  const hashes = new Map([...code].map(([name, text]) => [name, [hashOf(text)]] as const));
  writeManifest(
    folder,
    new Map(
      [...new Set([...Object.keys(before), ...code.keys()])].map((name) => [
        name,
        [...new Set([...(before[name] ?? []), ...(hashes.get(name) ?? [])])],
      ]),
    ),
  );
  for (const [name, text] of code) {
    const path = join(folder, name);
    if (readTextFile(path) !== text) {
      writeTextFile(path, text);
    }
  }
  const mine = new Set(Object.keys(before));
  for (const entry of folderEntries(folder)) {
    // A file of an older build that this one does not have. A file of the user stays.
    if (mine.has(entry.name) && !code.has(entry.name)) {
      removeFile(join(folder, entry.name));
    }
  }
  writeManifest(folder, hashes);
  return count + code.size;
}
