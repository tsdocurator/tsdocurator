/**
 * @fileoverview
 * @summary The helpers of the relations of the symbols.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { ITypeText, TSymbolRef } from '@tsdocurator/core/model';

/**
 * @summary Returns the first reference of a type text that names a symbol with a page.
 * @param {ITypeText} type The type text.
 * @param {(ref: TSymbolRef) => boolean} paged Tells if a symbol has a page.
 * @returns {TSymbolRef | undefined} The reference.
 */
export function headRef(
  type: ITypeText,
  paged: (ref: TSymbolRef) => boolean,
): TSymbolRef | undefined {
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
export function add<TKey, TValue>(map: Map<TKey, TValue[]>, key: TKey, value: TValue): void {
  const list = map.get(key);
  if (list === undefined) {
    map.set(key, [value]);
  } else {
    list.push(value);
  }
}
