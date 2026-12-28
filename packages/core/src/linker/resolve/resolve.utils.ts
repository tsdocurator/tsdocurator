/**
 * @fileoverview
 * @summary The helpers of the lookup of a reference.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { IDocModel, TSymbolRef } from '../../model/linked/linked.types.ts';

/**
 * @summary Finds a member of a symbol by name.
 * @param {IDocModel} model The model.
 * @param {TSymbolRef} ref The symbol.
 * @param {string} name The name of the member.
 * @returns {TSymbolRef | undefined} The member.
 */
function memberOf(model: IDocModel, ref: TSymbolRef, name: string): TSymbolRef | undefined {
  return model.symbols[ref]?.members?.find((member) => model.symbols[member]?.name === name);
}

/**
 * @summary Follows nested names, then a member, from a symbol.
 * @param {IDocModel} model The model.
 * @param {TSymbolRef} start The first symbol.
 * @param {readonly string[]} path The other names.
 * @param {string | undefined} member The member name.
 * @returns {TSymbolRef | undefined} The symbol.
 */
export function descend(
  model: IDocModel,
  start: TSymbolRef,
  path: readonly string[],
  member: string | undefined,
): TSymbolRef | undefined {
  let current: TSymbolRef | undefined = start;
  for (const name of path) {
    current = current === undefined ? undefined : memberOf(model, current, name);
  }
  return current === undefined || member === undefined ? current : memberOf(model, current, member);
}
