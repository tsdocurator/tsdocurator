/**
 * @fileoverview
 * @summary The types of the badges and the tags of a comment.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IDocComment } from '@tsdocurator/core/doctree';

/**
 * @summary A symbol or a module, for its badges.
 */
export interface IBadgeSource {
  /** The modifiers, such as `static`. A module has none. */
  readonly modifiers: readonly string[];
  /** The comment. */
  readonly doc?: IDocComment;
  /** The version that added the symbol or the module. */
  readonly since?: string;
}
