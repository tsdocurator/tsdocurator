/**
 * @fileoverview
 * @summary The constants of the reader of `tsdoc.json`.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import { TAG_PLACEMENT, TAG_SYNTAX } from '../doctree.const.ts';
import type { TTagPlacement } from '../doctree.types.ts';
import type { ITagShape } from './tsdoc-config.types.ts';

/**
 * @summary The syntax and placements for each TSDoc `syntaxKind`.
 * @type {Readonly<Record<string, ITagShape>>}
 */
export const KINDS: Readonly<Record<string, ITagShape>> = Object.freeze({
  /** A block tag with text content. */
  block: Object.freeze({
    syntax: TAG_SYNTAX.TEXT,
    placements: Object.freeze<TTagPlacement[]>([TAG_PLACEMENT.BLOCK]),
  }),
  /** An inline tag with text content. */
  inline: Object.freeze({
    syntax: TAG_SYNTAX.TEXT,
    placements: Object.freeze<TTagPlacement[]>([TAG_PLACEMENT.INLINE]),
  }),
  /** A block tag with no content. */
  modifier: Object.freeze({
    syntax: TAG_SYNTAX.MODIFIER,
    placements: Object.freeze<TTagPlacement[]>([TAG_PLACEMENT.BLOCK]),
  }),
});
