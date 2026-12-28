/**
 * @fileoverview
 * @summary The versions of a site: the record of each version folder, the list of the root, the order of the versions and the redirects.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { isThere, readText } from '../site.io.ts';
import { join, resolve } from 'node:path';

import { folderEntries } from '@tsdocurator/workspace';

import { LATEST, RECORD, RESERVED } from './versions.const.ts';
import { loadPageMatch } from './versions.io.ts';
import { isRecord } from './versions.schema.ts';
import type { IPageMatch, IVersionRecord, TVersionPages } from './versions.types.ts';
import { latestOf, pagePaths, redirectHtml, versionFolder } from './versions.utils.ts';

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
  if (!isThere(root)) {
    return [];
  }
  return folderEntries(root).flatMap((entry): IVersionRecord[] => {
    const file = join(root, entry.name, RECORD);
    if (!entry.isDirectory() || RESERVED.test(entry.name) || !isThere(file)) {
      return [];
    }
    let reason = 'It is not a record of the format 1.';
    try {
      const record: unknown = JSON.parse(readText(file));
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
 * @summary The functions that the build shares with the pages. The first call of {@linkcode nearestPage} loads them.
 * @type {IPageMatch | undefined}
 */
let pageMatch: IPageMatch | undefined;

/**
 * @summary Finds a page in the pages of another version, or the page that is nearest to it.
 * @description The steps are in `assets/js/versions.js`: the picker uses the same function.
 * @param {TVersionPages} pages The pages of the other version.
 * @param {string} path The page, relative to the folder of its locale.
 * @returns {string} The page to open.
 * @internal
 */
export function nearestPage(pages: TVersionPages, path: string): string {
  pageMatch ??= loadPageMatch();
  return pageMatch.nearestPage(pages, path);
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
