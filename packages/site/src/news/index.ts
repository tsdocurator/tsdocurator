/**
 * @fileoverview
 * @summary Loads the news feed at build time, so the pages have the entries with no script.
 * @description
 * The site shows the news in the base layer from the copy that the build loads. The
 * enhanced layer loads the feed again at run time (section 9.2 of `docs/ARCHITECTURE.md`).
 * Both use `parseNews` of `assets/js/news.js`.
 *
 * @example
 * Load a feed
 * ```ts
 * const { items } = await loadNews('https://example.com/news.json');
 * ```
 * @author MathAid
 */

export { loadNews } from './news.ts';
export type { ILoadedNews, INewsItem } from './news.types.ts';
