/**
 * @fileoverview
 * @summary The types of `news.js`, the news-feed reader that the build and the browser share.
 * @author MathAid
 */

/**
 * @summary One entry of a news feed.
 * @public
 */
export interface INewsItem {
  /** The title, as plain text. */
  readonly title: string;
  /** The date, as `YYYY-MM-DD`. */
  readonly date: string;
  /** The label, for example `Release`, `Guide` or `Deprecation`. */
  readonly label?: string;
  /** The link of the entry: `http:`, `https:` or relative. */
  readonly url?: string;
  /** The summary, as plain text. */
  readonly summary?: string;
}

/**
 * @summary Reads a news feed (JSON, Markdown with front matter, or HTML) and returns its entries, newest first.
 * @param {string} text The feed.
 * @param {string} [contentType] The content type of the response, when there is one.
 * @returns {INewsItem[]} The entries.
 * @public
 */
export function parseNews(text: string, contentType?: string): INewsItem[];
