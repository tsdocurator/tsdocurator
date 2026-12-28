/**
 * @fileoverview
 * @summary Builds the search index of a site: one compact table of every package, module, symbol, member and site page.
 * @description
 * The index is a classic script, `<version>/data/search/<locale>.js`, so it loads from
 * `file://` too, and the search worker loads it with `importScripts`. It adds
 * `globalThis.__TDC__.search` with the tables that `assets/js/search-core.js` reads:
 *
 * ```text
 *   { prefix, kinds[], pages[], places[], entries[[name, owner, kind, page, anchor, place]] }
 * ```
 *
 * Kinds, pages and places are tables, and entries point into them, so a page path or a
 * module id is written once. The script has a packed form of the index (`packSearchIndex`),
 * which `prepare` of `search-core.js` unpacks before the first query. The summaries are not in the index: the results read them
 * from the hover-card data, which the page loads anyway. Private members are not in the
 * index, as on the pages (P-008, R-20).
 *
 * @example
 * Write the index of a site
 * ```ts
 * files.set(`${plan.version}/data/search/${locale}.js`, searchIndexScript(site));
 * ```
 * @author MathAid
 */

export { buildSearchIndex, packSearchIndex, searchIndexScript } from './search.ts';
export type {
  IPackedSearchIndex,
  ISearchIndex,
  TPackedEntry,
  TPackedPage,
  TSearchEntry,
} from './search.types.ts';
