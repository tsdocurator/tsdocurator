/**
 * @fileoverview
 * @summary The validators of the versions of a site.
 * @description
 * They have no I/O. A check that finds a problem says what to change.
 * @author MathAid
 */

import { isBrand } from '../brand/index.ts';
import { VERSION_KIND } from './versions.const.ts';
import type { IVersionRecord, TVersionPages } from './versions.types.ts';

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
export function isRecord(value: unknown): value is IVersionRecord {
  const record = value as Partial<IVersionRecord> | null;
  return (
    typeof record === 'object' &&
    record !== null &&
    record.format === 1 &&
    typeof record.version === 'string' &&
    (record.kind === VERSION_KIND.RELEASE ||
      record.kind === VERSION_KIND.PRERELEASE ||
      record.kind === VERSION_KIND.CHANNEL) &&
    (record.date === undefined ||
      (/^\d{4}-\d{2}-\d{2}$/.test(record.date) && !Number.isNaN(Date.parse(record.date)))) &&
    Array.isArray(record.locales) &&
    record.locales.length > 0 &&
    record.locales.every((locale) => /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(locale)) &&
    typeof record.build === 'string' &&
    isPages(record.pages) &&
    isPages(record.moved) &&
    (record.brand === undefined || isBrand(record.brand)) &&
    (record.hasFonts === undefined || typeof record.hasFonts === 'boolean')
  );
}
