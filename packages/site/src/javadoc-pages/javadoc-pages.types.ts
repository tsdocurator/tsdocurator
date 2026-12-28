/**
 * @fileoverview
 * @summary The types of the pages of a package that Javadoc has too.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IDocSymbol } from '@tsdocurator/core/model';

/**
 * @summary One symbol or member that the site shows, with its page path.
 * @internal
 */
export interface IShownSymbol {
  /** The symbol. */
  readonly symbol: IDocSymbol;
  /** The top-level symbol of its page. The symbol itself for a top-level symbol. */
  readonly top: IDocSymbol;
  /** The names above a member, such as `Queue`, or `IQueueControl.commands` for a member of an object type. Empty for a top-level symbol. */
  readonly owner: string;
  /** The output path of its page, with an anchor for a member. */
  readonly path: string;
  /** The project of the symbol. */
  readonly project: string;
}

/**
 * @summary The versions of the `@since` tags of the site, in order.
 */
export interface ISinceOrder {
  /** The versions, the oldest first. */
  readonly versions: readonly string[];
  /** Returns the place of the version of a symbol, from 1, or 0 when the docs do not name one. */
  readonly rankOf: (symbol: IDocSymbol) => number;
}
