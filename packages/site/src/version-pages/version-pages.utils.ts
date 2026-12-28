/**
 * @fileoverview
 * @summary The helpers of the pages of the versions.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { escapeUrl } from '../html/index.ts';
import type { IVersionEntry, IVersionList } from '../versions/versions.types.ts';

/**
 * @summary Returns the path of the list of the versions in a language.
 * @param {string} [locale] The locale. Default: the page in the source language of the newest release.
 * @returns {string} The output path.
 * @internal
 */
export function versionsPath(locale?: string): string {
  return locale === undefined ? 'versions.html' : `versions.${locale}.html`;
}

/**
 * @summary Returns the path of the page of the releases in a language.
 * @param {string} [locale] The locale. Default: the page in the source language of the newest release.
 * @returns {string} The output path.
 * @internal
 */
export function releasesPath(locale?: string): string {
  return locale === undefined ? 'releases.html' : `releases.${locale}.html`;
}

/**
 * @summary Returns the output path of the overview of a version.
 * @param {IVersionEntry} entry The version.
 * @param {string} locale The locale of the reader. A version without it opens in its source language.
 * @returns {string} The path.
 */
export function overviewPath(entry: IVersionEntry, locale: string): string {
  const own = entry.locales.includes(locale) ? locale : (entry.locales[0] as string);
  return `${entry.folder}/${own}/index.html`;
}

/**
 * @summary Returns the address of the overview of a version.
 * @param {IVersionEntry} entry The version.
 * @param {string} locale The locale of the reader. A version without it opens in its source language.
 * @returns {string} The address, relative to the root.
 */
export function overviewOf(entry: IVersionEntry, locale: string): string {
  return escapeUrl(overviewPath(entry, locale));
}

/**
 * @summary Returns the version of the alias `latest` in a list.
 * @param {IVersionList} list The list. It has a version.
 * @returns {IVersionEntry} The version.
 */
export function newestOf(list: IVersionList): IVersionEntry {
  return list.versions.find((entry) => entry.folder === list.aliases['latest']) as IVersionEntry;
}
