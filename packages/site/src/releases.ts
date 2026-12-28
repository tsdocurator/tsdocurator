/**
 * @fileoverview
 * @summary The past releases of a project, in `releases.json` of the output folder: what npm and GitHub say about each one.
 * @description
 * `tsdocurator releases build` is the only command that uses the network, so it keeps what it
 * found in the site (P-033). Each later build reads the file, and makes the page of the
 * releases again with no network:
 *
 * ```text
 *   tsdocurator releases build --> releases.json --> tsdocurator build --> releases.html
 *                                                                    releases.<locale>.html
 * ```
 *
 * A release in the file can have no docs. The versions of the site are the folders with a
 * record (see `versions.ts`), and nothing else.
 *
 * @example
 * The releases that a site knows
 * ```ts
 * readReleases('docs-out').map((release) => release.version); // ['1.2.0', '1.1.0']
 * ```
 * @author MathAid
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { compareVersions, versionFolder, type TVersionKind } from './versions.ts';

/**
 * @summary What the npm registry says about a release.
 * @public
 */
export interface INpmState {
  /** The page of the package version. A registry that is not npmjs.org has none. */
  readonly url?: string;
  /** The npm tags of the release, such as `latest` and `next`. */
  readonly tags: readonly string[];
  /** The message of `npm deprecate`, when every package of the release is deprecated. */
  readonly deprecated?: string;
}

/**
 * @summary What GitHub says about a release.
 * @public
 */
export interface IGitHubState {
  /** The page of the release. */
  readonly url: string;
  /** The notes, in Markdown. */
  readonly notes?: string;
}

/**
 * @summary One past release of a project.
 * @public
 */
export interface IRelease {
  /** The version, for example `1.2.0`. A GitHub release with a tag that has no version uses the tag. */
  readonly version: string;
  /** The kind of the release. `channel` is a release whose name is not a version. */
  readonly kind: TVersionKind;
  /** The date of the release, `YYYY-MM-DD`. */
  readonly date?: string;
  /** The state on npm. Missing for a release that npm does not have. */
  readonly npm?: INpmState;
  /** The state on GitHub. Missing for a release that GitHub does not have. */
  readonly github?: IGitHubState;
}

/**
 * @summary The file of the releases, in the output folder.
 * @type {string}
 * @public
 */
export const RELEASES_FILE = 'releases.json';

/**
 * @summary Tells if a value is a web address. The page of the releases makes links of these addresses.
 * @param {unknown} value The value.
 * @returns {boolean} `true` for an `http:` or `https:` address.
 */
function isWebAddress(value: unknown): value is string {
  return typeof value === 'string' && /^https?:\/\/[^\s]+$/i.test(value);
}

/**
 * @summary Tells if a value has the form of a release. A build puts every release of the file in a page, so a bad one must not stop it.
 * @param {unknown} value The value.
 * @returns {boolean} `true` for a release.
 */
function isRelease(value: unknown): value is IRelease {
  const release = value as Partial<IRelease> | null;
  if (typeof release !== 'object' || release === null || typeof release.version !== 'string') {
    return false;
  }
  try {
    versionFolder(release.version);
  } catch {
    return false;
  }
  const { kind, date, npm, github } = release;
  return (
    (kind === 'release' || kind === 'prerelease' || kind === 'channel') &&
    (date === undefined || (/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)))) &&
    (npm === undefined ||
      (Array.isArray(npm?.tags) &&
        npm.tags.every((tag) => typeof tag === 'string') &&
        (npm.url === undefined || isWebAddress(npm.url)) &&
        (npm.deprecated === undefined || typeof npm.deprecated === 'string'))) &&
    (github === undefined ||
      (isWebAddress(github?.url) &&
        (github.notes === undefined || typeof github.notes === 'string')))
  );
}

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
      (a.kind === 'channel' && b.kind === 'channel'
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

/**
 * @summary Reads the releases that the output folder has from an earlier `tsdocurator releases build`.
 *
 * @description
 * A folder with no file has no releases. A release that this tsdocurator cannot read is not in
 * the result, and `warn` gets the reason.
 *
 * @example
 * Example 1: The releases before a build
 * ```ts
 * generateSite(model, { version: '1.3.0', releases: readReleases('docs-out') });
 * ```
 *
 * @example
 * Example 2: A folder that is not there
 * ```ts
 * readReleases('no-such-folder'); // []
 * ```
 *
 * @param {string} folder The output folder.
 * @param {(message: string) => void} [warn] Gets a message about a file or a release that cannot be read.
 * @returns {IRelease[]} The releases, the newest first.
 *
 * @public
 */
export function readReleases(
  folder: string,
  warn: (message: string) => void = () => undefined,
): IRelease[] {
  const file = join(resolve(folder), RELEASES_FILE);
  if (!existsSync(file)) {
    return [];
  }
  try {
    const value = JSON.parse(readFileSync(file, 'utf8')) as {
      /** The format of the file. */
      readonly format?: unknown;
      /** The releases. */
      readonly releases?: unknown;
    } | null;
    if (value?.format !== 1 || !Array.isArray(value.releases)) {
      throw new Error('It is not a list of the format 1.');
    }
    const good = value.releases.filter(isRelease);
    if (good.length < value.releases.length) {
      warn(
        `${value.releases.length - good.length} releases of ${RELEASES_FILE} cannot be read, so the page of the releases does not have them.`,
      );
    }
    return sortReleases(good);
  } catch (error) {
    warn(
      `${RELEASES_FILE} cannot be read, so the site has no page of the releases. ${(error as Error).message}`,
    );
    return [];
  }
}
