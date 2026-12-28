/**
 * @fileoverview
 * @summary The helpers of the generated zone.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { createHash } from 'node:crypto';
import {
  type IVersionRecord,
  latestOf,
  MODULE_SCRIPTS,
  pagePaths,
  VENDOR_FOLDER,
  VENDORED_MODULES,
  versionList,
} from '@tsdocurator/site';
import { HEADER } from './zone.const.ts';

/**
 * @summary Hashes a file. Git can change the line breaks, and that is no change of the user.
 * @param {string} text The text.
 * @returns {string} The SHA-256.
 */
export function hashOf(text: string): string {
  return createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
}

/**
 * @summary Makes the first script of the app: the data of the site, then `assets/boot.js`.
 * @param {readonly IVersionRecord[]} records The versions.
 * @param {string} script The text of `assets/boot.js`.
 * @returns {string} The script.
 */
export function bootScript(records: readonly IVersionRecord[], script: string): string {
  const folder = VENDOR_FOLDER.replace(/^assets\//, '');
  const data = {
    latest: latestOf(records)?.folder ?? '',
    builds: Object.fromEntries(records.map((record) => [record.folder, record.build])),
    modules: Object.fromEntries(
      Object.entries(VENDORED_MODULES).map(([name, path]) => [name, `${folder}/${path}`]),
    ),
    scripts: MODULE_SCRIPTS.map((name) => `js/${name}`),
  };
  return `${HEADER}(window.__TDC__ = window.__TDC__ || {}).app = ${JSON.stringify(data)};\n${script}`;
}

/**
 * @summary Makes the module with the versions and their pages, in the order of the menu.
 * @param {readonly IVersionRecord[]} records The versions.
 * @returns {string} The module.
 */
export function routesModule(records: readonly IVersionRecord[]): string {
  // A past release can be the last build, so the order of the builds is not the order of the versions.
  const versions = versionList(records).versions.map(({ build: _build, ...version }) => ({
    ...version,
    pages: pagePaths(records.find(({ folder }) => folder === version.folder)?.pages ?? {}),
  }));
  return `${HEADER}export const latest = ${JSON.stringify(latestOf(records)?.folder ?? '')};

export const versions = ${JSON.stringify(versions, null, 2)};
`;
}
