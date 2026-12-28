/**
 * @fileoverview
 * @summary Writes the parts of a page: as an HTML document for the static site, or as a JSON record for a framework project.
 * @description
 * The templates make the same parts for both outputs, so a framework project has the same pages
 * as the static site (section 18 of `docs/ARCHITECTURE.md`):
 *
 * ```text
 *   templates --> IPageParts --> HTML_WRITER   --> 1.0.0/en/tree.html        a document
 *                            \-> RECORD_WRITER --> 1.0.0/en/tree.html.json   a record, which an app shows
 * ```
 *
 * The addresses in the parts are relative to the page in both outputs. The client of an app
 * (`@tsdocurator/app`) changes them to addresses of the app.
 *
 * @example
 * Write a page as a document
 * ```ts
 * HTML_WRITER.page(parts); // '<!doctype html>\n<html lang="en" ...'
 * ```
 * @author MathAid
 */

export { HTML_WRITER, RECORD_WRITER } from './page-writer.ts';
export type {
  IPageIcon,
  IPageLock,
  IPageParts,
  IPageRecord,
  IPageRegion,
  IPageWriter,
  IRedirectRecord,
} from './page-writer.types.ts';
