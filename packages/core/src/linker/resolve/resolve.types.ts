/**
 * @fileoverview
 * @summary The types of the lookup of a reference.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ILinkTarget, TSymbolRef } from '../../model/linked/linked.types.ts';

/**
 * @summary The result of {@linkcode resolveReference}.
 * @public
 */
export interface IResolvedReference {
  /** The target, when exactly one was found. */
  readonly target?: ILinkTarget;
  /** The candidates, when more than one top-level symbol has the name. */
  readonly ambiguous?: readonly TSymbolRef[];
}
