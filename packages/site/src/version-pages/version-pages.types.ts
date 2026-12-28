/**
 * @fileoverview
 * @summary The types of the pages of the versions.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IBrandPlace } from '../brand/brand.types.ts';
import type { IPageWriter } from '../page-writer/page-writer.types.ts';
import type { IRelease } from '../releases/releases.types.ts';
import type { IVersionList } from '../versions/versions.types.ts';

/**
 * @summary The options of {@linkcode rootPages}.
 * @internal
 */
export interface IRootOptions {
  /** The versions of the site. */
  readonly list: IVersionList;
  /** The past releases, the newest first. Default: none, and the site has no page of the releases. */
  readonly releases?: readonly IRelease[];
  /** The version whose styles, logo and favicon the pages use. */
  readonly assets: IBrandPlace;
  /** The title of the site. Default: "Documentation" in the language of each page. */
  readonly title?: string;
  /** The text of the footer. Default: "Made with tsdocurator." in the language of each page. */
  readonly footer: string | undefined;
  /** Returns the font style sheet of a locale. */
  readonly fontsHref: (locale: string) => string | undefined;
  /** Writes the pages. Default: HTML documents. */
  readonly writer?: IPageWriter;
}
