/**
 * @fileoverview
 * @summary Helpers of the files of the output root.
 * @description
 * They have no I/O.
 * @author MathAid
 */

import { GOOGLE_FONTS_HREF } from '@tsdocurator/theme';

import type { IGenerateOptions } from '../generate/generate.types.ts';
import { HTML_WRITER, RECORD_WRITER } from '../page-writer/index.ts';
import type { IPageWriter } from '../page-writer/page-writer.types.ts';
import type { IVersionRecord } from '../versions/versions.types.ts';
import { SCRIPT_FONTS } from './root-files.const.ts';
import type { TThemeFonts } from './root-files.types.ts';

/**
 * @summary Returns the writer of the pages for the options of a site.
 * @param {IGenerateOptions} options The options.
 * @returns {IPageWriter} The writer.
 */
export function writerOf(options: IGenerateOptions): IPageWriter {
  return options.output === 'records' ? RECORD_WRITER : HTML_WRITER;
}

/**
 * @summary Returns the font style sheet that the pages of a locale load from another server.
 * @description
 * The site serves the faces of the deck itself, so most locales need none. The faces do not have the
 * letters of each script (R-28). A locale with such a script gets the font of its letters from Google Fonts.
 * @param {TThemeFonts} theme The theme.
 * @param {string} locale The locale.
 * @returns {string | undefined} The style sheet for the locale, or `undefined` for none.
 */
export function localeFonts(
  { fontsHref: href, hasFonts }: TThemeFonts,
  locale: string,
): string | undefined {
  const family = SCRIPT_FONTS[locale.split('-')[0]?.toLowerCase() ?? ''];
  if (hasFonts) {
    return family === undefined
      ? undefined
      : `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  }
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
 * @summary Returns the fonts of the pages of the root, which use the style sheet of a version.
 * @description
 * An earlier release of tsdocurator can be the maker of that version. Its style sheet has no fonts, so
 * the pages need the link to Google Fonts, as the pages of that version have it.
 * @param {TThemeFonts} theme The theme of this build.
 * @param {IVersionRecord} assets The version whose style sheet the pages use.
 * @returns {TThemeFonts} The fonts, for {@linkcode localeFonts}.
 */
export function rootFonts(theme: TThemeFonts, assets: IVersionRecord): TThemeFonts {
  return theme.hasFonts && assets.hasFonts !== true
    ? { hasFonts: false, fontsHref: GOOGLE_FONTS_HREF }
    : theme;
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
