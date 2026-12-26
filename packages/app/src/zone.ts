/**
 * @fileoverview
 * @summary Writes the generated zone of a framework project, and nothing else (R-38).
 * @description
 * The zone has two folders, with different rules:
 *
 * | Folder                       | Has                              | A file that the user changed        |
 * | ---------------------------- | -------------------------------- | ----------------------------------- |
 * | `src/tsdocurator/generated/` | the client, the routes, the types | stops the build, which names the file |
 * | `public/tsdocurator-data/`   | the pages, the styles, the icons | the build replaces it, as in a static site |
 *
 * `manifest.json` in the first folder has the hash of each file. A file whose hash is not in it
 * has a change of the user. The new hashes go into the manifest before the files, so a build that
 * stops in the middle does not look like a change.
 * @author MathAid
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LATEST,
  latestOf,
  MODULE_SCRIPTS,
  pagePaths,
  VENDOR_FOLDER,
  VENDORED_MODULES,
  versionList,
  writeSite,
  type IGeneratedSite,
  type IVersionRecord,
} from '@tsdocurator/site';
import { folderEntries } from '@tsdocurator/workspace';

/**
 * @summary The folder of the generated code, relative to the project.
 * @type {string}
 * @public
 */
export const CODE_FOLDER = 'src/tsdocurator/generated';

/**
 * @summary The folder of the generated data, relative to the project.
 * @type {string}
 * @public
 */
export const DATA_FOLDER = 'public/tsdocurator-data';

/** The file with the hashes, in the folder of the code. */
const MANIFEST = 'manifest.json';

/** The folder of the client. The path is the same from `src` and from `dist`. */
const ASSETS = fileURLToPath(new URL('../assets/', import.meta.url));

/** The names of the files of the code. */
const CODE_FILES: readonly string[] = ['client.js', 'client.d.ts', 'routes.js', 'routes.d.ts'];

/** The first line of every file of the zone. */
const HEADER =
  '/* tsdocurator made this file, and each build writes it again. Do not change it: a build stops when it finds a change. */\n';

/**
 * @summary The types of `routes.js`.
 * @type {string}
 */
const ROUTES_TYPES = `/** One version of the docs. */
export interface IDocsVersion {
  /** The folder of the version, which is the first part of the path of a page. */
  readonly folder: string;
  /** The version of the code. */
  readonly version: string;
  /** \`release\`, \`prerelease\`, or \`channel\` for a folder that each build of a channel replaces. */
  readonly kind: 'release' | 'prerelease' | 'channel';
  /** The date of the version, \`YYYY-MM-DD\`. */
  readonly date?: string;
  /** The languages, the source language first. */
  readonly locales: readonly string[];
  /** The pages. The path of a page in the app is \`<folder>/<locale>/<page>\`. */
  readonly pages: readonly string[];
}

/** The folder of the newest release. */
export declare const latest: string;

/** The versions of the docs, in the order of the menu: the newest first, and the channels. */
export declare const versions: readonly IDocsVersion[];
`;

/**
 * @summary The options of {@linkcode writeZone}.
 * @public
 */
export interface IZoneOptions {
  /** The folder of the project. */
  readonly app: string;
  /** The files to copy as they are: by output path, the absolute path of the source. */
  readonly copies: ReadonlyMap<string, string>;
  /** The versions that the project has already, from `readVersions`. Default: none. */
  readonly versions?: readonly IVersionRecord[];
  /** Replaces the generated files that the user changed. Default: `false`. */
  readonly isForced?: boolean;
}

/**
 * @summary The error for a generated file that the user changed.
 * @public
 */
export class EditedZoneError extends Error {
  /** The files, relative to the project. */
  readonly files: readonly string[];

  /**
   * @summary Makes the error.
   * @param {readonly string[]} files The files, relative to the project.
   */
  constructor(files: readonly string[]) {
    super(
      `These generated files have a change, so the build stops and writes nothing:\n${files
        .map((file) => `  ${file}\n`)
        .join('')}Move the change to a file of your own, or use --force to replace them.`,
    );
    this.name = 'EditedZoneError';
    this.files = files;
  }
}

/**
 * @summary The content of the manifest.
 */
interface IManifest {
  /** The hashes that each file can have, by its name. */
  readonly files: Readonly<Record<string, readonly string[]>>;
}

/**
 * @summary Hashes a file. Git can change the line breaks, and that is no change of the user.
 * @param {string} text The text.
 * @returns {string} The SHA-256.
 */
function hashOf(text: string): string {
  return createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
}

/**
 * @summary Reads the manifest of a project.
 * @param {string} folder The folder of the code.
 * @returns {IManifest['files']} The hashes. Empty when there is no manifest, or no one can read it.
 */
function readManifest(folder: string): IManifest['files'] {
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
function writeManifest(folder: string, hashes: ReadonlyMap<string, readonly string[]>): void {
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
 * @summary Finds the generated files that the user changed.
 * @param {string} folder The folder of the code.
 * @param {Iterable<string>} next The names of the files that the build writes.
 * @returns {string[]} The names. A file with no hash in the manifest counts when the build would replace it.
 */
function changedFiles(folder: string, next: Iterable<string>): string[] {
  const known = readManifest(folder);
  return [...new Set([...Object.keys(known), ...next])].sort().filter((name) => {
    const path = join(folder, name);
    return existsSync(path) && known[name]?.includes(hashOf(readFileSync(path, 'utf8'))) !== true;
  });
}

/**
 * @summary Makes the first script of the app: the data of the site, then `assets/boot.js`.
 * @param {readonly IVersionRecord[]} records The versions.
 * @returns {string} The script.
 */
function bootScript(records: readonly IVersionRecord[]): string {
  const folder = VENDOR_FOLDER.replace(/^assets\//, '');
  const data = {
    latest: latestOf(records)?.folder ?? '',
    builds: Object.fromEntries(records.map((record) => [record.folder, record.build])),
    modules: Object.fromEntries(
      Object.entries(VENDORED_MODULES).map(([name, path]) => [name, `${folder}/${path}`]),
    ),
    scripts: MODULE_SCRIPTS.map((name) => `js/${name}`),
  };
  return `${HEADER}(window.__TDC__ = window.__TDC__ || {}).app = ${JSON.stringify(data)};\n${readFileSync(join(ASSETS, 'boot.js'), 'utf8')}`;
}

/**
 * @summary Makes the module with the versions and their pages, in the order of the menu.
 * @param {readonly IVersionRecord[]} records The versions.
 * @returns {string} The module.
 */
function routesModule(records: readonly IVersionRecord[]): string {
  // A past release can be the last build, so the order of the builds is not the order of the versions.
  const versions = versionList(records).versions.map(({ build: _build, ...version }) => ({
    ...version,
    pages: pagePaths(records.find(({ folder }) => folder === version.folder)?.pages ?? {}),
  }));
  return `${HEADER}export const latest = ${JSON.stringify(latestOf(records)?.folder ?? '')};

export const versions = ${JSON.stringify(versions, null, 2)};
`;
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
    ...['client.js', 'client.d.ts'].map(
      (name) => [name, `${HEADER}${readFileSync(join(ASSETS, name), 'utf8')}`] as const,
    ),
    ['routes.js', routesModule(records)] as const,
    ['routes.d.ts', `${HEADER}${ROUTES_TYPES}`] as const,
  ]);
  const folder = join(options.app, CODE_FOLDER);
  if (options.isForced !== true) {
    checkZone(options.app);
  }

  // The first script is last: until then, the app shows the pages of the build before (R-18).
  const files = new Map([...site.files, ['boot.js', bootScript(records)] as const]);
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
    if (!existsSync(path) || readFileSync(path, 'utf8') !== text) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    }
  }
  const mine = new Set(Object.keys(before));
  for (const entry of folderEntries(folder)) {
    // A file of an older build that this one does not have. A file of the user stays.
    if (mine.has(entry.name) && !code.has(entry.name)) {
      rmSync(join(folder, entry.name));
    }
  }
  writeManifest(folder, hashes);
  return count + code.size;
}
