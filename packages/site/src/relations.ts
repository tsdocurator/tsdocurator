/**
 * @fileoverview
 * @summary Finds the relations between symbols for the Javadoc pages: the class and interface hierarchy, and where each type is used.
 * @description
 * {@linkcode findRelations} reads the type references of the linked model once:
 *
 * ```text
 *   heritage.extends     class --> its base class         interface --> its base interfaces
 *   heritage.implements  class --> its interfaces
 *   every type text      parameter, return, member type, type-alias body, heritage
 *                        --> a "use" of each symbol that the text names
 * ```
 *
 * The hierarchy and the uses only hold symbols that have a page, so every entry can be a
 * link. A reference to a symbol outside the workspace, such as `Error`, stays as text: it
 * shows as the root of a hierarchy tree.
 *
 * @example
 * The direct subclasses of a class
 * ```ts
 * const relations = findRelations(model, plan);
 * relations.subclasses.get('@fx/lib:Shape');
 * ```
 * @author MathAid
 */

import type { IDocModel, IDocSymbol, ITypeText, TSymbolRef } from '@tsdocurator/core/model';

import { isPrivate, type ISitePlan } from './plan.ts';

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

/**
 * @summary Returns the first reference of a type text that names a symbol with a page.
 * @param {ITypeText} type The type text.
 * @param {(ref: TSymbolRef) => boolean} paged Tells if a symbol has a page.
 * @returns {TSymbolRef | undefined} The reference.
 */
function headRef(type: ITypeText, paged: (ref: TSymbolRef) => boolean): TSymbolRef | undefined {
  const first = [...(type.references ?? [])].sort((a, b) => a.start - b.start)[0];
  // Only the head of the clause names the base type: `Base<Other>` extends Base, not Other.
  return first !== undefined &&
    first.start === 0 &&
    first.target !== undefined &&
    paged(first.target)
    ? first.target
    : undefined;
}

/**
 * @summary Adds a value to the list of a key of a map.
 * @template TKey The key type.
 * @template TValue The value type.
 * @param {Map<TKey, TValue[]>} map The map.
 * @param {TKey} key The key.
 * @param {TValue} value The value.
 * @returns {void}
 */
function add<TKey, TValue>(map: Map<TKey, TValue[]>, key: TKey, value: TValue): void {
  const list = map.get(key);
  if (list === undefined) {
    map.set(key, [value]);
  } else {
    list.push(value);
  }
}

/**
 * @summary Finds the hierarchy and the uses of the symbols of the site.
 *
 * @description
 * The function reads every symbol that the site shows: top-level symbols with a page and
 * their members that are not private. For a class or an interface it reads the heritage;
 * for every symbol it reads the type texts of its signatures, its type and its heritage,
 * and records a use for each top-level symbol with a page that a text names. A symbol does
 * not use itself, and one symbol records one use of each kind of a type.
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
    if (symbol.parent === undefined && (symbol.kind === 'class' || symbol.kind === 'interface')) {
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
      symbol.kind === 'type-alias' || symbol.kind === 'union' || symbol.kind === 'object'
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
