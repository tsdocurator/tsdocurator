/**
 * @fileoverview
 * @summary The helpers of the facts of the releases.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { compareVersions } from '../versions/index.ts';
import { VERSION_KIND } from '../versions/versions.const.ts';
import type { IRelease } from './releases.types.ts';

/**
 * @summary Sorts releases: the newest version first, and then the names that are not versions, by date.
 *
 * @example
 * Example 1: Releases in the order of Semantic Versioning
 * ```ts
 * sortReleases([release('1.9.0'), release('1.10.0')])[0].version; // '1.10.0'
 * ```
 *
 * @example
 * Example 2: The canaries come after the versions
 * ```ts
 * sortReleases([release('canary-2'), release('0.1.0')])[0].version; // '0.1.0'
 * ```
 *
 * @param {ReadonlyArray<T>} releases The releases.
 * @returns {T[]} A new list.
 * @template T The type of the releases.
 *
 * @public
 */
export function sortReleases<T extends IRelease>(releases: readonly T[]): T[] {
  return [...releases].sort(
    (a, b) =>
      (a.kind === VERSION_KIND.CHANNEL && b.kind === VERSION_KIND.CHANNEL
        ? (b.date ?? '').localeCompare(a.date ?? '')
        : 0) || compareVersions(b.version, a.version),
  );
}

/**
 * @summary Makes the text of `releases.json`.
 * @param {readonly IRelease[]} releases The releases. Fields that are not a part of the file are left out.
 * @returns {string} The JSON, the newest release first.
 * @public
 */
export function releasesJson(releases: readonly IRelease[]): string {
  const rows = sortReleases(releases).map(({ version, kind, date, npm, github }) => ({
    version,
    kind,
    ...(date === undefined ? {} : { date }),
    ...(npm === undefined ? {} : { npm }),
    ...(github === undefined ? {} : { github }),
  }));
  return `${JSON.stringify({ format: 1, releases: rows }, null, 2)}\n`;
}
