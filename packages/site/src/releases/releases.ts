/**
 * @fileoverview
 * @summary The past releases of a project, in `releases.json` of the output folder: what npm and GitHub say about each one.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { isThere, readText } from '../site.io.ts';
import { join, resolve } from 'node:path';

import { RELEASES_FILE } from './releases.const.ts';
import { isRelease } from './releases.schema.ts';
import type { IRelease } from './releases.types.ts';
import { sortReleases } from './releases.utils.ts';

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
  if (!isThere(file)) {
    return [];
  }
  try {
    const value = JSON.parse(readText(file)) as {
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
