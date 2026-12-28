/**
 * @fileoverview
 * @summary The types that more than one module of the package needs: what the templates share.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IDocModel, ILinkTarget } from '@tsdocurator/core/model';
import type { IAccent } from '@tsdocurator/theme';

import type { IBrandRecord } from './brand/brand.types.ts';
import type { IHeaderLink, INewsOptions, ISocialLinks } from './generate/generate.types.ts';
import type { ITranslator } from './i18n/i18n.types.ts';
import type { IPageWriter } from './page-writer/page-writer.types.ts';
import type { ISitePlan } from './plan/plan.types.ts';
import type { IPlaygroundPlan } from './playground/playground.types.ts';
import type { IRelations } from './relations/relations.types.ts';

/**
 * @summary Everything that the templates share: the model, the plan and the site options.
 * @public
 */
export interface ISiteContext {
  /** The linked model. */
  readonly model: IDocModel;
  /** The plan of the pages. */
  readonly plan: ISitePlan;
  /** The version of the documented code. Its folder is `plan.version`, which is the channel when there is one. */
  readonly version: string;
  /** The hash of the scripts, the styles and the data, for their addresses (R-18). */
  readonly build: string;
  /** The title of the site. */
  readonly title: string;
  /** The language of the pages, for the `lang` attribute. */
  readonly locale: string;
  /** The translations of the locale of the pages. */
  readonly i18n: ITranslator;
  /** Every locale of the site, the source first, for the language picker and `hreflang`. */
  readonly locales: readonly string[];
  /** Runs the search in a worker: only for a large index (`SEARCH_WORKER_SIZE`). */
  readonly searchWorker?: boolean;
  /** Returns the target of the reference whose tag starts at a source offset of a file. */
  readonly linkAt: (file: string, at: number) => ILinkTarget | undefined;
  /** The URL of the font style sheet, when the theme has one. */
  readonly fontsHref?: string;
  /** `true` when pages show the notice of the default icons (R-25). */
  readonly iconNotice: boolean;
  /** The text of the footer. */
  readonly footer: string;
  /** The hierarchy and the uses of the symbols. */
  readonly relations: IRelations;
  /** The runtime set of accents of the Appearance panel. */
  readonly accents: Readonly<Record<string, IAccent>>;
  /** The links of the header from the config. */
  readonly headerLinks: readonly IHeaderLink[];
  /** The social links of the floating pill. */
  readonly social: ISocialLinks;
  /** The news, when the site has a feed. */
  readonly news?: INewsOptions;
  /** The playground, when the config has a runner server. */
  readonly playground?: IPlaygroundPlan;
  /** The options of the landing page. */
  readonly landing?: ILandingOptions;
  /** The sign-in, for a site with protected pages (M10.3). */
  readonly signIn?: ISignInPlan;
  /** The logo and the favicon, when the config has them. */
  readonly brand?: IBrandRecord;
  /** Returns the web address of a line of a source file, for a site that links to its repository. */
  readonly sourceUrl?: (file: string, line: number) => string;
  /** Writes the pages: as documents, or as the records of a framework project. */
  readonly writer: IPageWriter;
}

/**
 * @summary The options of the landing page: the overview of the site (M10.3).
 * @public
 */
export interface ILandingOptions {
  /** `page`: the sidebar, the page and the rail. `wide`: the page takes the whole width. Default: `wide` for an HTML landing page, else `page`. */
  readonly layout?: 'page' | 'wide';
  /** Shows the table of the packages under the landing page. Default: `true`. */
  readonly packages?: boolean;
  /** Shows the README of the root when the site has no landing page. Default: `true`. */
  readonly readme?: boolean;
}

/**
 * @summary What the pages say about the sign-in of the site.
 * @internal
 */
export interface ISignInPlan {
  /** The output path of the script with the options of the sign-in. */
  readonly data: string;
}

/**
 * @summary A group of symbols on a page: its id, the message key of its label, its icon, and the kinds of its symbols.
 * @internal
 */
export type TSymbolGroup = readonly [
  id: string,
  label: string,
  icon: string,
  kinds: readonly string[],
];
