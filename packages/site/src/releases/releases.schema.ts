/**
 * @fileoverview
 * @summary The validators of the facts of the releases.
 * @description
 * They have no I/O. A check that finds a problem says what to change.
 * @author MathAid
 */

import { versionFolder } from '../versions/index.ts';
import { VERSION_KIND } from '../versions/versions.const.ts';
import type { IRelease } from './releases.types.ts';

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
export function isRelease(value: unknown): value is IRelease {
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
    (kind === VERSION_KIND.RELEASE ||
      kind === VERSION_KIND.PRERELEASE ||
      kind === VERSION_KIND.CHANNEL) &&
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
