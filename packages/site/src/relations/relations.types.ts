/**
 * @fileoverview
 * @summary The types of the relations of the symbols.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TSymbolRef } from '@tsdocurator/core/model';

/**
 * @summary Where a type is used.
 * @description
 * `parameter`: the type of a parameter. `return`: a return type. `member`: the type of a
 * field, an accessor or a variable. `definition`: the body of a type alias. `heritage`: an
 * `extends` or `implements` clause.
 * @public
 */
export type TUseKind = 'parameter' | 'return' | 'member' | 'definition' | 'heritage';

/**
 * @summary One use of a type: the symbol that uses it, and how.
 * @public
 */
export interface IUse {
  /** The symbol whose signature, type or heritage names the type. */
  readonly by: TSymbolRef;
  /** How the symbol uses the type. */
  readonly kind: TUseKind;
}

/**
 * @summary The relations between the symbols of the site.
 * @public
 */
export interface IRelations {
  /** The base classes and the base interfaces that a type extends, by type: workspace references, or the text of an outside type. */
  readonly extends: ReadonlyMap<TSymbolRef, readonly IHeritageLink[]>;
  /** The interfaces that a class implements, by class. */
  readonly implements: ReadonlyMap<TSymbolRef, readonly IHeritageLink[]>;
  /** The direct subclasses of a class, or the interfaces that extend an interface. */
  readonly subtypes: ReadonlyMap<TSymbolRef, readonly TSymbolRef[]>;
  /** The classes that implement an interface directly. */
  readonly implementers: ReadonlyMap<TSymbolRef, readonly TSymbolRef[]>;
  /** The uses of each type, in model order. */
  readonly uses: ReadonlyMap<TSymbolRef, readonly IUse[]>;
}

/**
 * @summary One entry of an `extends` or `implements` clause.
 * @public
 */
export interface IHeritageLink {
  /** The workspace symbol, when the clause names one with a page. */
  readonly ref?: TSymbolRef;
  /** The text of the clause entry, for example `Error` or `Map<string, T>`. */
  readonly text: string;
}
