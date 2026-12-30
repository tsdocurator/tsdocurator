/**
 * @fileoverview
 * @summary The types of the generator.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { buildTheme, IThemeOptions } from '@tsdocurator/theme';

import type { INewsItem } from '../../assets/js/news.d.ts';
import type { IBrandOptions } from '../brand/brand.types.ts';
import type { planBrand } from '../brand/index.ts';
import type { ICatalog } from '../i18n/i18n.types.ts';
import type { ISitePlan } from '../plan/plan.types.ts';
import type { planPlayground } from '../playground/index.ts';
import type { IPlaygroundOptions } from '../playground/playground.types.ts';
import type { IRelease } from '../releases/releases.types.ts';
import type { ISignInOptions } from '../sign-in/sign-in.types.ts';
import type { ILandingOptions } from '../site.types.ts';
import type { IVersionRecord } from '../versions/versions.types.ts';
import type { TVisibility } from '../visibility/visibility.types.ts';

/**
 * @summary The options of {@linkcode generateSite}.
 * @public
 */
export interface IGenerateOptions {
  /** The version of the documented code, for example `1.0.0`. It is the version folder too, when there is no channel. Default: `current`. */
  readonly version?: string;
  /** The channel, such as `canary` or `next`: one version folder that each build of the channel replaces. Default: none. */
  readonly channel?: string;
  /** The date of the version, `YYYY-MM-DD`, for the list of the versions. Default: no date. */
  readonly date?: string;
  /** The versions that the output folder has already, from `readVersions`. A record of the folder of this build gives the pages that moved. Default: none. */
  readonly versions?: readonly IVersionRecord[];
  /** The versions of the protected folder, from `readVersions`, for a site with sign-in. Default: none. */
  readonly protectedVersions?: readonly IVersionRecord[];
  /** The past releases that the output folder knows, from `readReleases`. Default: none, and the site has no page of the releases. */
  readonly releases?: readonly IRelease[];
  /** The source locale: the language of the code and the comments, and the first locale of the site. Default: `en`. */
  readonly locale?: string;
  /** The other locales of the site, such as `['fr', 'ar']`. Each gets its own folder of pages. Default: none. */
  readonly targets?: readonly string[];
  /** The translation catalogs of the project, by target locale (P-019). */
  readonly catalogs?: Readonly<Record<string, ICatalog>>;
  /** The title of the site. Default: "Documentation" in the language of each locale. */
  readonly title?: string;
  /** The text of the footer. Default: "Made with tsdocurator." in the language of each locale. */
  readonly footer?: string;
  /** The design-system options: tokens, fonts, icons and extra CSS. Default: the theme of the deck. */
  readonly theme?: IThemeOptions;
  /** The links of the header, such as a store or a blog. Default: none. */
  readonly headerLinks?: readonly IHeaderLink[];
  /** The social links of the floating pill. Default: none. */
  readonly social?: ISocialLinks;
  /** The news feed: its address, for the enhanced layer, and the entries that the build loaded with `loadNews`. Default: no news. */
  readonly news?: INewsOptions;
  /** The runner server that runs the examples. Default: none, and the examples are source code only. */
  readonly playground?: IPlaygroundOptions;
  /** The options of the landing page. Default: the README of the root and the table of the packages. */
  readonly landing?: ILandingOptions;
  /** `public`: only what a user of a library can import, with no `@internal` symbol. `all`: also the symbols that only the package uses. Default: `all`. */
  readonly visibility?: TVisibility;
  /** The logo and the favicon. Default: the first letter of the title, and no favicon. */
  readonly brand?: IBrandOptions;
  /** The repository that the places in the source link to. Default: none, and the pages show the path of the file. */
  readonly source?: ISourceOptions;
  /** The sign-in and the protected files. Default: none, and every page is public. */
  readonly signIn?: ISignInOptions;
  /** `html`: the documents of a static site. `records`: the JSON pages of a framework project. Default: `html`. */
  readonly output?: 'html' | 'records';
}

/**
 * @summary The repository that the site links to, for each place in the source.
 * @public
 */
export interface ISourceOptions {
  /** The web address of a line, with `{file}`, and also `{line}` and `{commit}`, such as `https://github.com/owner/name/blob/{commit}/{file}#L{line}`. */
  readonly url: string;
  /** The hash of the commit, for `{commit}`. */
  readonly commit?: string;
}

/**
 * @summary The files that only a signed-in reader gets, for the content server.
 * @public
 */
export interface IProtectedPart {
  /** The content of every file, by its path on the content server. */
  readonly files: ReadonlyMap<string, string>;
  /** The files to copy as they are: by path on the content server, the path in the workspace. */
  readonly copies: ReadonlyMap<string, string>;
}

/**
 * @summary One link of the header.
 * @public
 */
export interface IHeaderLink {
  /** The text of the link. */
  readonly label: string;
  /** The address. A web address opens another site and shows the external-link icon. */
  readonly href: string;
  /** The hover description of the link. */
  readonly description?: string;
  /** The icon name of the icon map. Default: `external-link` for a web address, else none. */
  readonly icon?: string;
}

/**
 * @summary The social links of the floating pill, by kind.
 * @public
 */
export interface ISocialLinks {
  /** The source repository. */
  readonly repository?: string;
  /** The community chat. */
  readonly chat?: string;
  /** The video channel. */
  readonly video?: string;
  /** The news or release feed. */
  readonly feed?: string;
}

/**
 * @summary The news of the site.
 * @public
 */
export interface INewsOptions {
  /** The address of the feed, which the enhanced layer loads again at run time. */
  readonly url?: string;
  /** The entries that the build loaded, newest first. */
  readonly items: readonly INewsItem[];
  /** The number of entries to show. Default: `3`. */
  readonly count?: number;
}

/**
 * @summary The result of {@linkcode generateSite}.
 * @public
 */
export interface IGeneratedSite {
  /** The plan of the pages of the source locale. */
  readonly plan: ISitePlan;
  /** The plans of the pages, by locale, the source first. */
  readonly plans: ReadonlyMap<string, ISitePlan>;
  /** The version folder of the site: the version, or its channel. */
  readonly folder: string;
  /** The content of every file, by its path in the output folder, with `/` separators. The list of the versions is last. */
  readonly files: ReadonlyMap<string, string>;
  /** The files to copy as they are, such as the images of the resources: by output path, the path in the workspace. The logo and the favicon have the path of the options, and the fonts have an absolute path. Use `resolve(workspace, path)`, which keeps an absolute path. */
  readonly copies: ReadonlyMap<string, string>;
  /** The files of the protected folder, for a site with sign-in. They must never be on the public web server. */
  readonly protectedPart?: IProtectedPart;
  /** The warnings for the user, for example the notice of the default icons (R-25). */
  readonly warnings: readonly string[];
}

/**
 * @summary What every part of a version shares.
 */
export interface IVersionBase {
  /** The options of the site. */
  readonly options: IGenerateOptions;
  /** The version of the documented code. */
  readonly version: string;
  /** The version folder. */
  readonly folder: string;
  /** The locales, the source first. */
  readonly locales: readonly string[];
  /** The theme. */
  readonly theme: ReturnType<typeof buildTheme>;
  /** The playground, when the config has a runner server. */
  readonly playground?: ReturnType<typeof planPlayground>;
  /** The logo and the favicon, when the site has them. */
  readonly brand?: ReturnType<typeof planBrand>;
}
