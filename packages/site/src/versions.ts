/**
 * @fileoverview
 * @summary The versions of a site: the record of each version folder, the list of the root, the order of the versions and the redirects.
 * @description
 * A build makes one version and knows the others from the output folder (A-27). Each version
 * folder describes itself in `data/version.json`, so the list of the site is a function of
 * the folders that are there. Nothing else has to stay in step:
 *
 * ```text
 *   <out>/1.0.0/data/version.json  --+
 *   <out>/canary/data/version.json --+--> readVersions --> generateSite --> versions.json  (HTTP)
 *   the version of this build      --+                                     versions.js    (from disk)
 *                                                                          versions.html  (no script)
 *                                                                          latest/...     (redirects)
 *                                                                          index.html
 * ```
 *
 * | Kind         | Folder          | Example                 | Can be `latest`                   |
 * | ------------ | --------------- | ----------------------- | --------------------------------- |
 * | `release`    | the version     | `1.2.0`                 | yes, the one with the highest version |
 * | `prerelease` | the version     | `2.0.0-beta.1`          | when the site has no release      |
 * | `channel`    | the channel     | `canary` with `2.0.0-canary.7` | when the site has no other version |
 *
 * @example
 * The versions of a folder, and the newest one
 * ```ts
 * latestOf(readVersions('docs-out'))?.folder; // '1.2.0'
 * ```
 * @author MathAid
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

import { folderEntries } from '@tsdocurator/workspace';

import { isBrand, type IBrandRecord } from './brand.ts';
import { escapeHtml, escapeUrl } from './html.ts';
import { relativeUrl } from './urls.ts';

/**
 * @summary The kind of a version.
 * @public
 */
export type TVersionKind = 'release' | 'prerelease' | 'channel';

/**
 * @summary The pages of a version: the names with no `.html`, by folder. Every locale of the version has the same pages.
 * @public
 */
export type TVersionPages = Readonly<Record<string, readonly string[]>>;

/**
 * @summary One version in the list of the site.
 * @public
 */
export interface IVersionEntry {
  /** The folder of the version in the output folder: the version, or the name of its channel. */
  readonly folder: string;
  /** The version of the documented code, for example `1.2.0`. */
  readonly version: string;
  /** The kind of the version. */
  readonly kind: TVersionKind;
  /** The date of the version, `YYYY-MM-DD`. */
  readonly date?: string;
  /** The locales of the version, the source first. */
  readonly locales: readonly string[];
  /** The hash of the scripts, the styles and the data of the version, for the addresses of these files. */
  readonly build: string;
}

/**
 * @summary The record of a version, in `<folder>/data/version.json`.
 * @public
 */
export interface IVersionRecord extends IVersionEntry {
  /** The format of the record. */
  readonly format: 1;
  /** The pages. */
  readonly pages: TVersionPages;
  /** The pages that an earlier build of this folder had, and this one does not. The build writes a redirect for each one. */
  readonly moved: TVersionPages;
  /** The logo and the favicon of the version. The pages of the root show the ones of the newest version. */
  readonly brand?: IBrandRecord;
}

/**
 * @summary The list of the versions of a site, in `versions.json`.
 * @public
 */
export interface IVersionList {
  /** The format of the list. The meaning of a field never changes in one format, because the pages of old versions read the list of new builds. */
  readonly format: 1;
  /** The folder of each alias. */
  readonly aliases: Readonly<Record<string, string>>;
  /** The versions, the newest first. */
  readonly versions: readonly IVersionEntry[];
}

/**
 * @summary The alias of the newest release, and the folder of its redirects.
 * @type {string}
 * @public
 */
export const LATEST = 'latest';

/**
 * @summary The file of the record in a version folder.
 * @type {string}
 */
const RECORD = 'data/version.json';

/**
 * @summary The parts of a version: its numbers, its prerelease and its build.
 * @type {RegExp}
 */
const VERSION = /^v?(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * @summary The names in the output folder that are not versions: the redirects and the files of the root.
 * @type {RegExp}
 */
const RESERVED = /^(?:latest|index\.html|(?:versions|releases)\..*)$/i;

/**
 * @summary Checks the name of a version folder.
 *
 * @description
 * The name is a part of every address of the version, and a folder on every file system. So
 * it can have only letters, digits, `.`, `_`, `+` and `-`, it starts with a letter or a digit,
 * and it does not end with a dot. `latest` and the files of the root are not free.
 *
 * @example
 * Example 1: A version
 * ```ts
 * versionFolder('1.2.0-beta.1'); // '1.2.0-beta.1'
 * ```
 *
 * @example
 * Example 2: A name that cannot be a folder
 * ```ts
 * versionFolder('feature/docs'); // throws a RangeError
 * ```
 *
 * @param {string} name The version, or the name of the channel.
 * @returns {string} The name.
 * @throws {RangeError} When the name cannot be a version folder.
 *
 * @public
 */
export function versionFolder(name: string): string {
  if (
    !/^[A-Za-z0-9](?:[A-Za-z0-9._+-]{0,98}[A-Za-z0-9_+-])?$/.test(name) ||
    /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(name)
  ) {
    throw new RangeError(
      `"${name}" cannot be a version folder. Use letters, digits, ".", "_", "+" and "-", and start with a letter or a digit.`,
    );
  }
  if (RESERVED.test(name)) {
    throw new RangeError(
      `"${name}" is a name of tsdocurator in the output folder. Use another one.`,
    );
  }
  return name;
}

/**
 * @summary Returns the kind of a version from its text.
 * @description A version with a prerelease part, such as `2.0.0-beta.1`, is a prerelease. A
 * name with no numbers, such as `main`, is a channel.
 * @param {string} version The version.
 * @returns {TVersionKind} The kind.
 * @public
 */
export function versionKind(version: string): TVersionKind {
  const parts = VERSION.exec(version);
  return parts === null
    ? /^v?\d/.test(version)
      ? 'release'
      : 'channel'
    : parts[2] === undefined
      ? 'release'
      : 'prerelease';
}

/**
 * @summary Compares two versions in the order of Semantic Versioning.
 *
 * @description
 * Numbers compare as numbers, a missing number is 0, and a prerelease comes before its
 * release. A text that is not a version comes before every version, and two such texts
 * compare as texts.
 *
 * @example
 * Example 1: Sort versions, the oldest first
 * ```ts
 * ['1.10.0', '1.9.0', '1.10.0-rc.1'].sort(compareVersions); // ['1.9.0', '1.10.0-rc.1', '1.10.0']
 * ```
 *
 * @example
 * Example 2: A version with two numbers
 * ```ts
 * compareVersions('1.2', '1.2.0'); // 0
 * ```
 *
 * @param {string} a The first version.
 * @param {string} b The second version.
 * @returns {number} Less than 0 when `a` comes first, more than 0 when `b` does, else 0.
 *
 * @public
 */
export function compareVersions(a: string, b: string): number {
  const left = VERSION.exec(a);
  const right = VERSION.exec(b);
  if (left === null || right === null) {
    return left === right ? (a < b ? -1 : a > b ? 1 : 0) : left === null ? -1 : 1;
  }
  const numbers = (parts: RegExpExecArray): number[] => (parts[1] ?? '').split('.').map(Number);
  const [first, second] = [numbers(left), numbers(right)];
  for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
    const difference = (first[index] ?? 0) - (second[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  const [before, after] = [left[2]?.split('.'), right[2]?.split('.')];
  if (before === undefined || after === undefined) {
    return before === after ? 0 : before === undefined ? 1 : -1;
  }
  for (let index = 0; index < Math.max(before.length, after.length); index += 1) {
    const [x, y] = [before[index], after[index]];
    if (x === undefined || y === undefined) {
      return x === undefined ? -1 : 1;
    }
    const [xNumber, yNumber] = [/^\d+$/.test(x), /^\d+$/.test(y)];
    if (xNumber && yNumber && Number(x) !== Number(y)) {
      return Number(x) - Number(y);
    }
    if (xNumber !== yNumber) {
      return xNumber ? -1 : 1;
    }
    if (!xNumber && x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

/**
 * @summary Sorts versions, the newest first: by version, then by date for texts that are not versions.
 * @param {ReadonlyArray<T>} entries The versions.
 * @returns {T[]} A new list.
 * @template T The type of the versions.
 */
function newestFirst<T extends IVersionEntry>(entries: readonly T[]): T[] {
  const byDate = (a: T, b: T): number => (b.date ?? '').localeCompare(a.date ?? '');
  return [...entries].sort((a, b) =>
    a.kind === 'channel' && b.kind === 'channel'
      ? byDate(a, b) || a.folder.localeCompare(b.folder)
      : compareVersions(b.version, a.version) || byDate(a, b) || a.folder.localeCompare(b.folder),
  );
}

/**
 * @summary Returns the version of the alias `latest`.
 *
 * @description
 * It is the release with the highest version, not the last one that was built: a fix for an
 * old line, such as `1.4.7`, does not hide `2.0.0`. A site with no release uses its newest
 * prerelease, and a site with only channels the channel with the last date.
 *
 * @example
 * Example 1: A release wins over a newer prerelease
 * ```ts
 * latestOf([beta2, release1])?.folder; // '1.0.0'
 * ```
 *
 * @example
 * Example 2: The versions of a folder
 * ```ts
 * latestOf(readVersions('docs-out'));
 * ```
 *
 * @param {ReadonlyArray<T>} entries The versions.
 * @returns {T | undefined} The version, or `undefined` for an empty list.
 * @template T The type of the versions.
 *
 * @public
 */
export function latestOf<T extends IVersionEntry>(entries: readonly T[]): T | undefined {
  const sorted = newestFirst(entries);
  return (
    sorted.find((entry) => entry.kind === 'release') ??
    sorted.find((entry) => entry.kind === 'prerelease') ??
    sorted[0]
  );
}

/**
 * @summary Makes the list of a site.
 * @param {readonly IVersionEntry[]} entries The versions.
 * @returns {IVersionList} The list, the newest version first.
 * @public
 */
export function versionList(entries: readonly IVersionEntry[]): IVersionList {
  const latest = latestOf(entries);
  return {
    format: 1,
    aliases: latest === undefined ? {} : { [LATEST]: latest.folder },
    versions: newestFirst(entries).map((entry) => ({
      folder: entry.folder,
      version: entry.version,
      kind: entry.kind,
      ...(entry.date === undefined ? {} : { date: entry.date }),
      locales: entry.locales,
      build: entry.build,
    })),
  };
}

/**
 * @summary Tells if a value has the form of the packed pages.
 * @description The names become file paths of the redirects, so a name that leaves its folder is not good.
 * @param {unknown} value The value.
 * @returns {boolean} `true` for page names by folder.
 */
function isPages(value: unknown): value is TVersionPages {
  const safe = (path: unknown): boolean =>
    typeof path === 'string' && !/[\\:]|^\/|(?:^|\/)\.\.?(?:\/|$)/.test(path);
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.entries(value).every(
      ([folder, names]) => safe(folder) && Array.isArray(names) && names.every(safe),
    )
  );
}

/**
 * @summary Tells if a value has the form of a record.
 * @description A build uses every record of the output folder, so one bad record must not stop it later.
 * @param {unknown} value The value.
 * @returns {boolean} `true` for a record of the format 1.
 */
function isRecord(value: unknown): value is IVersionRecord {
  const record = value as Partial<IVersionRecord> | null;
  return (
    typeof record === 'object' &&
    record !== null &&
    record.format === 1 &&
    typeof record.version === 'string' &&
    (record.kind === 'release' || record.kind === 'prerelease' || record.kind === 'channel') &&
    (record.date === undefined ||
      (/^\d{4}-\d{2}-\d{2}$/.test(record.date) && !Number.isNaN(Date.parse(record.date)))) &&
    Array.isArray(record.locales) &&
    record.locales.length > 0 &&
    record.locales.every((locale) => /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(locale)) &&
    typeof record.build === 'string' &&
    isPages(record.pages) &&
    isPages(record.moved) &&
    (record.brand === undefined || isBrand(record.brand))
  );
}

/**
 * @summary Reads the records of the versions in an output folder.
 *
 * @description
 * A folder with no record is not a version. A folder with a record that this tsdocurator cannot
 * read is not in the result either, so the picker does not show it: `warn` gets the reason.
 * The name of the folder wins over the name in the record.
 *
 * @example
 * Example 1: The versions before a build
 * ```ts
 * const versions = readVersions('docs-out');
 * generateSite(model, { version: '1.1.0', versions });
 * ```
 *
 * @example
 * Example 2: A folder that is not there
 * ```ts
 * readVersions('no-such-folder'); // []
 * ```
 *
 * @param {string} folder The output folder.
 * @param {(message: string) => void} [warn] Gets a message for each record that cannot be read.
 * @returns {IVersionRecord[]} The records, by the order of the folder names.
 *
 * @public
 */
export function readVersions(
  folder: string,
  warn: (message: string) => void = () => undefined,
): IVersionRecord[] {
  const root = resolve(folder);
  if (!existsSync(root)) {
    return [];
  }
  return folderEntries(root).flatMap((entry): IVersionRecord[] => {
    const file = join(root, entry.name, RECORD);
    if (!entry.isDirectory() || RESERVED.test(entry.name) || !existsSync(file)) {
      return [];
    }
    let reason = 'It is not a record of the format 1.';
    try {
      const record: unknown = JSON.parse(readFileSync(file, 'utf8'));
      if (isRecord(record)) {
        return [{ ...record, folder: versionFolder(entry.name) }];
      }
    } catch (error) {
      reason = (error as Error).message;
    }
    warn(
      `The version "${entry.name}" is not in the list of the versions, because ${entry.name}/${RECORD} cannot be read. ${reason}`,
    );
    return [];
  });
}

/**
 * @summary Packs page paths by their folder.
 * @param {Iterable<string>} paths The paths, relative to the folder of the locale, such as `api/@x/core/Queue.html`.
 * @returns {TVersionPages} The names, by folder, both in order.
 * @internal
 */
export function packPages(paths: Iterable<string>): TVersionPages {
  const folders = new Map<string, string[]>();
  for (const path of [...paths].sort()) {
    const at = path.lastIndexOf('/');
    const folder = at < 0 ? '' : path.slice(0, at);
    folders.set(folder, [
      ...(folders.get(folder) ?? []),
      path.slice(at + 1).replace(/\.html$/, ''),
    ]);
  }
  return Object.fromEntries([...folders].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * @summary Lists the page paths of packed pages.
 * @param {TVersionPages} pages The packed pages.
 * @returns {string[]} The paths, relative to the folder of the locale.
 * @public
 */
export function pagePaths(pages: TVersionPages): string[] {
  return Object.entries(pages).flatMap(([folder, names]) =>
    names.map((name) => `${folder === '' ? '' : `${folder}/`}${name}.html`),
  );
}

/**
 * @summary The functions that the build shares with the pages, from `assets/js/versions.js`.
 */
interface IPageMatch {
  /** Finds a page in the pages of another version, or the nearest one. */
  readonly nearestPage: (pages: TVersionPages, path: string) => string;
}

/**
 * @summary The shared functions. The file is a classic script, because the pages load it from disk too, so it runs in its own context here.
 * @type {IPageMatch}
 */
const MATCH: IPageMatch = (() => {
  const sandbox: {
    /** The functions that the script adds. */
    TDCVersions?: IPageMatch;
  } = {};
  runInNewContext(
    readFileSync(new URL('../assets/js/versions.js', import.meta.url), 'utf8'),
    sandbox,
  );
  return sandbox.TDCVersions as IPageMatch;
})();

/**
 * @summary Finds a page in the pages of another version, or the page that is nearest to it.
 * @description The steps are in `assets/js/versions.js`: the picker uses the same function.
 * @param {TVersionPages} pages The pages of the other version.
 * @param {string} path The page, relative to the folder of its locale.
 * @returns {string} The page to open.
 * @internal
 */
export function nearestPage(pages: TVersionPages, path: string): string {
  return MATCH.nearestPage(pages, path);
}

/**
 * @summary Writes a page that sends the browser to another page.
 * @description
 * The script keeps the section of the address, which a refresh loses. With no script, the
 * refresh goes to the start of the page.
 * @param {string} from The output path of the page.
 * @param {string} to The output path of the target.
 * @param {string} [was] The page that the reader wanted, when the target is another one. The target shows a note.
 * @returns {string} The HTML document.
 * @internal
 */
export function redirectHtml(from: string, to: string, was?: string): string {
  const url = `${relativeUrl(from, to)}${was === undefined ? '' : `?was=${encodeURIComponent(was)}`}`;
  const script = JSON.stringify(url).replace(/</g, '\\u003c');
  return `<!doctype html>
<meta charset="utf-8">
<title>${escapeHtml(to)}</title>
<link rel="canonical" href="${escapeUrl(relativeUrl(from, to))}">
<script>location.replace(${script}${was === undefined ? '+location.hash' : ''})</script>
<noscript><meta http-equiv="refresh" content="0; url=${escapeUrl(url)}"></noscript>
<a href="${escapeUrl(url)}">${escapeHtml(to)}</a>
`;
}

/**
 * @summary Makes the redirects of the pages that an earlier build of a version folder had.
 * @param {IVersionRecord} record The record of the version of this build.
 * @param {typeof redirectHtml} [redirect] Writes a redirect. Default: `redirectHtml`.
 * @returns {Map<string, string>} The files, by output path.
 * @internal
 */
export function movedFiles(
  record: IVersionRecord,
  redirect: typeof redirectHtml = redirectHtml,
): Map<string, string> {
  const files = new Map<string, string>();
  for (const path of pagePaths(record.moved)) {
    const target = nearestPage(record.pages, path);
    for (const locale of record.locales) {
      const prefix = `${record.folder}/${locale}/`;
      files.set(`${prefix}${path}`, redirect(`${prefix}${path}`, `${prefix}${target}`, path));
    }
  }
  return files;
}

/**
 * @summary Lists the pages of an earlier build that a new build does not have.
 * @description
 * A page whose name differs from a new one only by its case is left out: on Windows and
 * macOS, its redirect would replace the new page.
 * @param {IVersionRecord | undefined} before The record of the earlier build of the folder.
 * @param {TVersionPages} pages The pages of the new build.
 * @returns {TVersionPages} The pages that need a redirect.
 * @internal
 */
export function movedPages(
  before: IVersionRecord | undefined,
  pages: TVersionPages,
): TVersionPages {
  if (before === undefined) {
    return {};
  }
  const used = new Set(pagePaths(pages).map((path) => path.toLowerCase()));
  return packPages(
    [...pagePaths(before.pages), ...pagePaths(before.moved)].filter((path) => {
      const free = !used.has(path.toLowerCase());
      used.add(path.toLowerCase());
      return free;
    }),
  );
}

/**
 * @summary Makes the redirects of the folder `latest`: an address that always goes to the newest release.
 *
 * @description
 * The folder has a redirect for each page of the newest release, and for each page that any
 * other version of the site has. So a link to `latest/` from outside keeps working when a
 * page moves or goes away (R-31):
 *
 * ```text
 *   latest/en/api/@x/core/Queue.html --> 1.1.0/en/api/@x/state/Queue.html?was=...
 * ```
 *
 * @param {readonly IVersionRecord[]} records The records of every version.
 * @param {typeof redirectHtml} [redirect] Writes a redirect. Default: `redirectHtml`.
 * @returns {Map<string, string>} The files, by output path.
 * @internal
 */
export function latestFiles(
  records: readonly IVersionRecord[],
  redirect: typeof redirectHtml = redirectHtml,
): Map<string, string> {
  const files = new Map<string, string>();
  const latest = latestOf(records);
  if (latest === undefined) {
    return files;
  }
  const targets = new Map<string, readonly [path: string, target: string]>();
  // The pages of the newest release come first, so they win over a name that differs only by case.
  for (const record of [latest, ...records.filter((each) => each !== latest)]) {
    for (const path of [...pagePaths(record.pages), ...pagePaths(record.moved)]) {
      if (!targets.has(path.toLowerCase())) {
        targets.set(path.toLowerCase(), [path, nearestPage(latest.pages, path)]);
      }
    }
  }
  const locales = new Set(records.flatMap((record) => record.locales));
  for (const locale of locales) {
    const own = latest.locales.includes(locale) ? locale : (latest.locales[0] as string);
    for (const [path, target] of targets.values()) {
      const from = `${LATEST}/${locale}/${path}`;
      files.set(
        from,
        redirect(from, `${latest.folder}/${own}/${target}`, target === path ? undefined : path),
      );
    }
  }
  files.set(`${LATEST}/index.html`, redirect(`${LATEST}/index.html`, 'index.html'));
  return files;
}
