/**
 * @fileoverview
 * @summary The types of the versions of a site.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IBrandRecord } from '../brand/brand.types.ts';
import type { VERSION_KIND } from './versions.const.ts';

/**
 * @summary The kind of a version.
 * @public
 */
export type TVersionKind = (typeof VERSION_KIND)[keyof typeof VERSION_KIND];

/**
 * @summary The pages of a version: the names with no `.html`, by folder. Every locale of the version has the same pages.
 * @public
 */
export type TVersionPages = Readonly<Record<string, readonly string[]>>;

/**
 * @summary One version in the list of the site.
 * @public
 */
export interface IVersionEntry {
  /** The folder of the version in the output folder: the version, or the name of its channel. */
  readonly folder: string;
  /** The version of the documented code, for example `1.2.0`. */
  readonly version: string;
  /** The kind of the version. */
  readonly kind: TVersionKind;
  /** The date of the version, `YYYY-MM-DD`. */
  readonly date?: string;
  /** The locales of the version, the source first. */
  readonly locales: readonly string[];
  /** The hash of the scripts, the styles and the data of the version, for the addresses of these files. */
  readonly build: string;
}

/**
 * @summary The record of a version, in `<folder>/data/version.json`.
 * @public
 */
export interface IVersionRecord extends IVersionEntry {
  /** The format of the record. */
  readonly format: 1;
  /** The pages. */
  readonly pages: TVersionPages;
  /** The pages that an earlier build of this folder had, and this one does not. The build writes a redirect for each one. */
  readonly moved: TVersionPages;
  /** The logo and the favicon of the version. The pages of the root show the ones of the newest version. */
  readonly brand?: IBrandRecord;
  /** `true` when the style sheet of the version has the fonts. The pages of the root use the style sheet of the newest version. */
  readonly hasFonts?: boolean;
}

/**
 * @summary The list of the versions of a site, in `versions.json`.
 * @public
 */
export interface IVersionList {
  /** The format of the list. The meaning of a field never changes in one format, because the pages of old versions read the list of new builds. */
  readonly format: 1;
  /** The folder of each alias. */
  readonly aliases: Readonly<Record<string, string>>;
  /** The versions, the newest first. */
  readonly versions: readonly IVersionEntry[];
}

/**
 * @summary The functions that the build shares with the pages, from `assets/js/versions.js`.
 * @internal
 */
export interface IPageMatch {
  /** Finds a page in the pages of another version, or the nearest one. */
  readonly nearestPage: (pages: TVersionPages, path: string) => string;
}
