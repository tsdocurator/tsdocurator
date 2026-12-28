/**
 * @fileoverview
 * @summary The types of the Markdown of a comment.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IRenderEnv } from '../markdown-parser/markdown-parser.types.ts';

/**
 * @summary The options of {@linkcode renderCommentMarkdown}.
 * @public
 */
export interface ICommentMarkdownOptions {
  /** The HTML of each placeholder, by its position. */
  readonly parts: readonly string[];
  /** Keeps the formatting elements of the comment. Default: `true`. Pass `false` for text from outside the repository, such as a translation. */
  readonly html?: boolean;
  /** Rewrites the address of a link or an image, as in `renderMarkdown`. */
  readonly href?: (href: string, kind: 'link' | 'image') => string | null | undefined;
  /** Attributes for each block at the top level, such as `lang` and `dir`. */
  readonly attributes?: Readonly<Record<string, string>>;
  /** Renders only the first block, for a row of a list. Default: `false`. */
  readonly first?: boolean;
}

/**
 * @summary The state of one render of a comment, which markdown-it passes to the rules as `env`.
 */
export interface ICommentEnv extends IRenderEnv {
  /** The HTML of each placeholder. */
  readonly parts: readonly string[];
  /** The elements of the comment that are not closed, or closed and not opened. Their tags are text. */
  readonly unbalanced: ReadonlySet<string>;
}
