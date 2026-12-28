/**
 * @fileoverview
 * @summary The types of the sections of the releases.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ITranslator } from '../i18n/i18n.types.ts';

/**
 * @summary What the page needs from the site.
 * @internal
 */
export interface IReleasesContext {
  /** The translations of the page. */
  readonly i18n: ITranslator;
  /** The language of the notes: the source language of the site. */
  readonly source: string;
  /** Returns the address of the docs of a version, or `undefined` when the site does not have them. */
  readonly docsOf: (version: string) => string | undefined;
  /** Writes a date in the language of the page. */
  readonly dateHtml: (date: string | undefined) => string;
}
