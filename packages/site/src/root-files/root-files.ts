/**
 * @fileoverview
 * @summary Makes the files that all the versions of a site share.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { buildTheme } from '@tsdocurator/theme';

import { dataScript } from '../data-scripts/index.ts';
import type { IGenerateOptions } from '../generate/generate.types.ts';
import { protection } from '../protected/index.ts';
import { rootPages } from '../version-pages/index.ts';
import { latestFiles, latestOf, versionList } from '../versions/index.ts';
import type { IVersionRecord } from '../versions/versions.types.ts';
import type { TThemeFonts } from './root-files.types.ts';
import { localeFonts, rootFonts, wholeRecords, writerOf } from './root-files.utils.ts';

/**
 * @summary Makes the files of the root that every version shares.
 * @param {readonly IVersionRecord[]} records The versions of the site, with their public pages.
 * @param {readonly IVersionRecord[]} whole The versions of the site, with every page: a redirect of `latest` leads to a protected page too.
 * @param {IVersionRecord} assets The version whose styles the root pages use.
 * @param {IGenerateOptions} options The title, the footer and the releases.
 * @param {TThemeFonts} theme The fonts of the theme.
 * @returns {Map<string, string>} The files. The list of the versions is last.
 */
export function rootFiles(
  records: readonly IVersionRecord[],
  whole: readonly IVersionRecord[],
  assets: IVersionRecord,
  options: IGenerateOptions,
  theme: TThemeFonts,
): Map<string, string> {
  const list = versionList(records);
  // The notes of the releases are content too, so a site that is all protected does not have them.
  const isClosed = options.signIn !== undefined && protection(options.signIn.protect).everything;
  const writer = writerOf(options);
  const fonts = rootFonts(theme, assets);
  const pages = [
    ...latestFiles(whole, writer.redirect),
    ...rootPages({
      writer,
      list,
      assets,
      ...(options.releases === undefined || isClosed ? {} : { releases: options.releases }),
      ...(options.title === undefined ? {} : { title: options.title }),
      footer: options.footer,
      fontsHref: (locale) => localeFonts(fonts, locale),
    }),
  ];
  return new Map([
    ...pages.map(([path, content]) => [writer.file(path), content] as const),
    // The list is last: until then, the pages show the versions of the build before (R-18).
    ['versions.js', dataScript('versions', list)] as const,
    ['versions.json', `${JSON.stringify(list, null, 2)}\n`] as const,
  ]);
}

/**
 * @summary Makes the files of the root again, with no model: the redirects of `latest`, the pages of the versions and the releases, and the list.
 *
 * @description
 * `tsdocurator releases build` uses it after new facts from npm or GitHub, when no version is
 * built. The root pages use the styles of the newest version.
 *
 * @example
 * Example 1: Show new release notes
 * ```ts
 * const options = { versions: readVersions(out), releases: readReleases(out) };
 * writeSite(refreshRoot(options), out);
 * ```
 *
 * @example
 * Example 2: A site with no version has no root
 * ```ts
 * refreshRoot({ versions: [] }).size; // 0
 * ```
 *
 * @param {IGenerateOptions} options The versions, the releases, the title, the footer and the theme.
 * @returns {Map<string, string>} The files, by output path. Empty for a site with no version.
 *
 * @public
 */
export function refreshRoot(options: IGenerateOptions): Map<string, string> {
  const records = options.versions ?? [];
  const latest = latestOf(records);
  return latest === undefined
    ? new Map()
    : rootFiles(
        records,
        wholeRecords(records, options),
        latest,
        options,
        buildTheme(options.theme),
      );
}
