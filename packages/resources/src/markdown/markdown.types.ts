/**
 * @fileoverview
 * @summary The types of the Markdown of a document.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IMarkdownPartCount, IMarkdownTranslation } from '../translate/translate.types.ts';

/**
 * @summary One heading of a rendered document, for the table of contents.
 * @public
 */
export interface IMarkdownHeading {
  /** The level, 1 to 6. */
  readonly level: number;
  /** The id of the heading element. */
  readonly id: string;
  /** The text of the heading, without Markdown. */
  readonly text: string;
  /** `true` for a heading in the source language, in a document that has translations. */
  readonly untranslated?: boolean;
}

/**
 * @summary A local or remote address in a Markdown document.
 * @public
 */
export interface IMarkdownLink {
  /** The address as written. */
  readonly href: string;
  /** `link` for a link, `image` for an image or another embedded file. */
  readonly kind: 'link' | 'image';
  /** The line of the document, from 1. */
  readonly line: number;
}

/**
 * @summary A `{@link}` tag of a Markdown document.
 * @public
 */
export interface IMarkdownReference {
  /** The reference, such as `Queue#peek`. */
  readonly target: string;
  /** The line of the document, from 1. */
  readonly line: number;
}

/**
 * @summary The options of {@linkcode renderMarkdown}.
 * @public
 */
export interface IMarkdownOptions {
  /**
   * Rewrites the address of a link or an image. Return `undefined` to keep it, or `null`
   * when the target is not on the site: a link becomes text, an image its alternative text.
   */
  readonly href?: (href: string, kind: 'link' | 'image') => string | null | undefined;
  /** Gives the address of the target of a `{@link}` tag, or `undefined` when it does not resolve. */
  readonly reference?: (target: string) => string | undefined;
  /** Keeps the HTML of the document. Default: `true`, for repository content (A-09). */
  readonly html?: boolean;
  /**
   * Leaves out a `#` heading at the start of the document, because the page shows the title.
   * Default: `false`.
   */
  readonly dropTitle?: boolean;
  /** Ids that the page uses already, so the heading ids do not repeat them. */
  readonly reservedIds?: readonly string[];
  /** A text before each heading id, for a document that is only a part of a page. Default: none. */
  readonly idPrefix?: string;
  /** The translations of the text parts of the document. Default: none. */
  readonly translation?: IMarkdownTranslation;
  /** The headings of the source, for a whole-file translation: the same headings get the same ids. */
  readonly sourceHeadings?: readonly IMarkdownHeading[];
}

/**
 * @summary A rendered Markdown document.
 * @public
 */
export interface IRenderedMarkdown {
  /** The HTML. */
  readonly html: string;
  /** The headings, in order, with their ids. */
  readonly headings: readonly IMarkdownHeading[];
  /** The text of the `#` heading at the start, when there is one. */
  readonly title?: string;
  /** The targets of the `{@link}` tags that did not resolve. */
  readonly unresolved: readonly string[];
  /** The numbers of translated and other text parts, when the options have a translation. */
  readonly parts?: IMarkdownPartCount;
}

/**
 * @summary The result of {@linkcode markdownLinks}.
 * @public
 */
export interface IMarkdownScan {
  /** The addresses of links, images and raw HTML. */
  readonly links: readonly IMarkdownLink[];
  /** The `{@link}` tags. */
  readonly references: readonly IMarkdownReference[];
  /** The text of the first `#` heading, when there is one. */
  readonly title?: string;
}
