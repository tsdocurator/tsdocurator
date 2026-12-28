/**
 * @fileoverview
 * @summary The types of the news.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { INewsItem } from '../../assets/js/news.js';

export type { INewsItem };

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
 * @summary The answer of a server.
 * @internal
 */
export interface IFetchedText {
  /** `true` for an answer with a status from 200 to 299. */
  readonly isGood: boolean;
  /** The status of the answer. */
  readonly status: number;
  /** The text, or an empty string for an answer that is not a success. */
  readonly text: string;
  /** The value of the `Content-Type` header, or an empty string. */
  readonly type: string;
}
