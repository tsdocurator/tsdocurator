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

import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

import { parseNews, type INewsItem } from '../assets/js/news.js';

export type { INewsItem } from '../assets/js/news.js';

/**
 * @summary The result of {@linkcode loadNews}.
 * @public
 */
export interface ILoadedNews {
  /** The entries, newest first. Empty when the feed cannot be read. */
  readonly items: readonly INewsItem[];
  /** The problem, for the build warnings, when the feed cannot be read. */
  readonly warning?: string;
}

/**
 * @summary The content types of feed files, by extension.
 * @type {Readonly<Record<string, string>>}
 */
const FILE_TYPES: Readonly<Record<string, string>> = {
  /** JSON. */
  '.json': 'application/json',
  /** HTML. */
  '.html': 'text/html',
  /** HTML. */
  '.htm': 'text/html',
  /** Markdown. */
  '.md': 'text/markdown',
};

/**
 * @summary Loads a news feed from a web address or a file.
 *
 * @description
 * A source that starts with `http:` or `https:` is fetched, with a time limit. Any other
 * source is a file path. The function does not throw: when the feed cannot be read, it
 * returns no entries and a warning, so a build does not fail because a news server is
 * down.
 *
 * @example
 * Example 1: A feed on a server
 * ```ts
 * await loadNews('https://example.com/news.json');
 * ```
 *
 * @example
 * Example 2: A Markdown file in the repository
 * ```ts
 * await loadNews('docs/news.md');
 * ```
 *
 * @param {string} source The web address or the file path.
 * @param {number} [timeout] The time limit of a fetch, in milliseconds. Default: `10000`.
 * @returns {Promise<ILoadedNews>} The entries, and a warning when the feed cannot be read.
 *
 * @public
 */
export async function loadNews(source: string, timeout = 10_000): Promise<ILoadedNews> {
  try {
    if (/^https?:/i.test(source)) {
      const response = await fetch(source, { signal: AbortSignal.timeout(timeout) });
      if (!response.ok) {
        return { items: [], warning: `The news feed ${source} answered ${response.status}.` };
      }
      return {
        items: parseNews(await response.text(), response.headers.get('content-type') ?? ''),
      };
    }
    const text = await readFile(source, 'utf8');
    return { items: parseNews(text, FILE_TYPES[extname(source).toLowerCase()] ?? '') };
  } catch (error) {
    return {
      items: [],
      warning: `The news feed ${source} cannot be read: ${(error as Error).message}`,
    };
  }
}
