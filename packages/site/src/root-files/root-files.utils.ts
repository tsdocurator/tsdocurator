/**
 * @fileoverview
 * @summary Helpers of the files of the output root.
 * @description
 * They have no I/O.
 * @author MathAid
 */

import type { IGenerateOptions } from '../generate/generate.types.ts';
import { HTML_WRITER, RECORD_WRITER } from '../page-writer/index.ts';
import type { IPageWriter } from '../page-writer/page-writer.types.ts';
import type { IVersionRecord } from '../versions/versions.types.ts';
import { SCRIPT_FONTS } from './root-files.const.ts';

/**
 * @summary Returns the writer of the pages for the options of a site.
 * @param {IGenerateOptions} options The options.
 * @returns {IPageWriter} The writer.
 */
export function writerOf(options: IGenerateOptions): IPageWriter {
  return options.output === 'records' ? RECORD_WRITER : HTML_WRITER;
}

/**
 * @summary Adds the font of the script of a locale to the Google Fonts style sheet, when the site uses Google Fonts.
 * @param {string | undefined} href The font style sheet of the theme.
 * @param {string} locale The locale.
 * @returns {string | undefined} The style sheet for the locale.
 */
export function localeFonts(href: string | undefined, locale: string): string | undefined {
  const family = SCRIPT_FONTS[locale.split('-')[0]?.toLowerCase() ?? ''];
  if (
    href === undefined ||
    family === undefined ||
    !href.startsWith('https://fonts.googleapis.com/css2?')
  ) {
    return href;
  }
  return href.replace('&display=swap', `&family=${family}&display=swap`);
}

/**
 * @summary Returns the versions with every page: the record of the protected folder wins over the public one.
 * @param {readonly IVersionRecord[]} records The versions, with their public pages.
 * @param {IGenerateOptions} options The versions of the protected folder.
 * @returns {IVersionRecord[]} The versions.
 */
export function wholeRecords(
  records: readonly IVersionRecord[],
  options: IGenerateOptions,
): IVersionRecord[] {
  const whole = new Map((options.protectedVersions ?? []).map((each) => [each.folder, each]));
  return records.map((record) => whole.get(record.folder) ?? record);
}
