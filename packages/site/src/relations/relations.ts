/**
 * @fileoverview
 * @summary Finds the relations between symbols for the Javadoc pages: the class and interface hierarchy, and where each type is used.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import {
  SYMBOL_KIND,
  type IDocModel,
  type IDocSymbol,
  type ITypeText,
  type TSymbolRef,
} from '@tsdocurator/core/model';

import { isPrivate } from '../plan/index.ts';
import type { ISitePlan } from '../plan/plan.types.ts';
import type { IHeritageLink, IRelations, IUse, TUseKind } from './relations.types.ts';
import { add, headRef } from './relations.utils.ts';

/**
 * @summary Finds the hierarchy and the uses of the symbols of the site.
 *
 * @description
 * The function reads every symbol that the site shows. These are the top-level symbols with a page,
 * and their members that are not private. It reads the heritage of each class and interface. For
 * every symbol, it reads the type texts of the signatures, the type and the heritage. It records a
 * use for each top-level symbol with a page that a text names. A symbol does not use itself, and
 * one symbol records one use of each kind of a type.
 *
 * @example
 * Example 1: The interfaces that a class implements
 * ```ts
 * findRelations(model, plan).implements.get('@fx/lib:PriorityQueue'); // [{ ref: '@fx/lib:ICollection', text: 'ICollection<T>' }]
 * ```
 *
 * @example
 * Example 2: The parameters that take a type
 * ```ts
 * findRelations(model, plan).uses.get('@fx/lib:Comparator')?.filter((use) => use.kind === 'parameter');
 * ```
 *
 * @param {IDocModel} model The linked model.
 * @param {ISitePlan} plan The plan of the pages.
 * @returns {IRelations} The relations.
 *
 * @public
 */
export function findRelations(model: IDocModel, plan: ISitePlan): IRelations {
  const paged = (ref: TSymbolRef): boolean => plan.symbols.has(ref);
  const shown = (symbol: IDocSymbol): boolean =>
    plan.pathOf({ ref: symbol.id }) !== undefined && !isPrivate(symbol);
  const extendsMap = new Map<TSymbolRef, IHeritageLink[]>();
  const implementsMap = new Map<TSymbolRef, IHeritageLink[]>();
  const subtypes = new Map<TSymbolRef, TSymbolRef[]>();
  const implementers = new Map<TSymbolRef, TSymbolRef[]>();
  const uses = new Map<TSymbolRef, IUse[]>();
  const seen = new Set<string>();

  const use = (type: ITypeText | undefined, by: IDocSymbol, kind: TUseKind): void => {
    for (const reference of type?.references ?? []) {
      const target = reference.target;
      const key = `${target}\0${by.id}\0${kind}`;
      if (target === undefined || target === by.id || !paged(target) || seen.has(key)) {
        continue;
      }
      seen.add(key);
      add(uses, target, { by: by.id, kind });
    }
  };

  for (const symbol of Object.values(model.symbols)) {
    if (!shown(symbol)) {
      continue;
    }
    if (
      symbol.parent === undefined &&
      (symbol.kind === SYMBOL_KIND.CLASS || symbol.kind === SYMBOL_KIND.INTERFACE)
    ) {
      for (const type of symbol.heritage?.extends ?? []) {
        const ref = headRef(type, paged);
        add(
          extendsMap,
          symbol.id,
          ref === undefined ? { text: type.text } : { ref, text: type.text },
        );
        if (ref !== undefined) {
          add(subtypes, ref, symbol.id);
        }
      }
      for (const type of symbol.heritage?.implements ?? []) {
        const ref = headRef(type, paged);
        add(
          implementsMap,
          symbol.id,
          ref === undefined ? { text: type.text } : { ref, text: type.text },
        );
        if (ref !== undefined) {
          add(implementers, ref, symbol.id);
        }
      }
    }
    for (const signature of symbol.signatures ?? []) {
      for (const parameter of signature.parameters) {
        use(parameter.type, symbol, 'parameter');
      }
      use(signature.returnType, symbol, 'return');
    }
    use(
      symbol.type,
      symbol,
      symbol.kind === SYMBOL_KIND.TYPE_ALIAS ||
        symbol.kind === SYMBOL_KIND.UNION ||
        symbol.kind === SYMBOL_KIND.OBJECT
        ? 'definition'
        : 'member',
    );
    for (const type of [
      ...(symbol.heritage?.extends ?? []),
      ...(symbol.heritage?.implements ?? []),
    ]) {
      use(type, symbol, 'heritage');
    }
  }
  return { extends: extendsMap, implements: implementsMap, subtypes, implementers, uses };
}
