/**
 * @fileoverview
 * @summary The types of the Markdown parser.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IMarkdownHeading, IMarkdownOptions } from '../markdown/markdown.types.ts';

/**
 * @summary The state of one render, which markdown-it passes to the rules as `env`.
 * @internal
 */
export interface IRenderEnv {
  /** The options of the render. */
  readonly options: IMarkdownOptions;
  /** The ids used so far, with the number of times. */
  readonly ids: Map<string, number>;
  /** The headings so far. */
  readonly headings: IMarkdownHeading[];
  /** The unresolved references so far. */
  readonly unresolved: string[];
}

/**
 * @summary The data of a `{@link}` token.
 */
export interface IReferenceMeta {
  /** `link`, `linkcode` or `linkplain`. */
  readonly tag: string;
  /** The reference. */
  readonly target: string;
  /** The text of the link, when the tag has one. */
  readonly label?: string;
}

/**
 * @summary The data of a link token that the renderer turned into text.
 */
export interface ILinkMeta {
  /** `true` when the site does not have the target of the link. */
  readonly unlinked?: boolean;
}
