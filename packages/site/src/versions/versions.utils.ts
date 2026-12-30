/**
 * @fileoverview
 * @summary The helpers of the versions of a site.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { escapeHtml, escapeUrl } from '../html/index.ts';
import { relativeUrl } from '../urls/index.ts';
import {
  LATEST,
  REDIRECT_SCRIPT,
  REDIRECT_STYLE,
  RESERVED,
  VERSION,
  VERSION_KIND,
} from './versions.const.ts';
import type {
  IVersionEntry,
  IVersionList,
  IVersionRecord,
  TVersionKind,
  TVersionPages,
} from './versions.types.ts';

/**
 * @summary Checks the name of a version folder.
 *
 * @description
 * The name is a part of every address of the version, and a folder on every file system. So it can
 * have only letters, digits, `.`, `_`, `+` and `-`. It starts with a letter or a digit, and it does
 * not end with a dot. `latest` and the files of the root are not free.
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
      ? VERSION_KIND.RELEASE
      : VERSION_KIND.CHANNEL
    : parts[2] === undefined
      ? VERSION_KIND.RELEASE
      : VERSION_KIND.PRERELEASE;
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
    a.kind === VERSION_KIND.CHANNEL && b.kind === VERSION_KIND.CHANNEL
      ? byDate(a, b) || a.folder.localeCompare(b.folder)
      : compareVersions(b.version, a.version) || byDate(a, b) || a.folder.localeCompare(b.folder),
  );
}

/**
 * @summary Returns the version of the alias `latest`.
 *
 * @description
 * It is the release with the highest version, not the release of the last build. So a fix for an
 * old line, such as `1.4.7`, does not hide `2.0.0`. A site with no release uses its newest
 * prerelease. A site with only channels uses the channel with the last date.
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
    sorted.find((entry) => entry.kind === VERSION_KIND.RELEASE) ??
    sorted.find((entry) => entry.kind === VERSION_KIND.PRERELEASE) ??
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
 * @summary Writes a page that sends the browser to another page.
 * @description
 * The script keeps the section of the address, which a refresh loses. With no script, the
 * refresh goes to the start of the page. {@linkcode REDIRECT_STYLE} hides the link while the browser waits.
 * @param {string} from The output path of the page.
 * @param {string} to The output path of the target.
 * @param {string} [was] The page that the reader wanted, when the target is another one. The target shows a note.
 * @returns {string} The HTML document.
 * @internal
 */
export function redirectHtml(from: string, to: string, was?: string): string {
  const url = `${relativeUrl(from, to)}${was === undefined ? '' : `?was=${encodeURIComponent(was)}`}`;
  return `<!doctype html>
<meta charset="utf-8">
<title>${escapeHtml(to)}</title>
<link rel="canonical" href="${escapeUrl(relativeUrl(from, to))}">
<style>${REDIRECT_STYLE}</style>
<noscript><meta http-equiv="refresh" content="0; url=${escapeUrl(url)}"></noscript>
<a href="${escapeUrl(url)}">${escapeHtml(to)}</a>
<script>${REDIRECT_SCRIPT}</script>
`;
}

/**
 * @summary Lists the pages of an earlier build that a new build does not have.
 * @description
 * The function leaves out a page whose name differs from a new one only by its case. On Windows and
 * macOS, its redirect replaces the new page.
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
