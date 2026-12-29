/**
 * @fileoverview
 * @summary The types of the HTML of a comment.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TInlineNode } from '@tsdocurator/core/doctree';
import type { ILinkTarget } from '@tsdocurator/core/model';

/**
 * @summary The data and the functions for the links of one page.
 * @public
 */
export interface IRenderContext {
  /** The file that the comment comes from, relative to the workspace root, to find its links. */
  readonly file: string;
  /** Returns the target of the reference whose tag starts at a source offset of a file. */
  readonly linkAt: (file: string, at: number) => ILinkTarget | undefined;
  /** Returns the relative URL of a target from the current page, or `undefined` when it has no page. */
  readonly href: (target: ILinkTarget) => string | undefined;
  /** Rewrites the address of a Markdown link or image, as in `renderMarkdown`. */
  readonly address?: (href: string, kind: 'link' | 'image') => string | null | undefined;
  /** The locale of the page. In another locale than `sourceLocale`, a comment with a translation comes from outside the repository, so its HTML is text (R-21). */
  readonly locale?: string;
  /** Tells if inline nodes are a fallback to the source text of a translation. Not there in the source locale. */
  readonly untranslated?: (nodes: readonly TInlineNode[]) => boolean;
  /** The source locale, for the `lang` of a fallback. */
  readonly sourceLocale?: string;
  /** The note of a fallback, such as "Not translated", in the language of the page. */
  readonly untranslatedNote?: string;
}
