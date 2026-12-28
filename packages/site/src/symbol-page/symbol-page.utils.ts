/**
 * @fileoverview
 * @summary Helpers of the page of a symbol.
 * @description
 * They have no I/O.
 * @author MathAid
 */

import type { IDocSymbol } from '@tsdocurator/core/model';

/**
 * @summary Returns the label of a member in "On this page": its name, with `()` for a callable member.
 * @param {IDocSymbol} member The member.
 * @returns {string} The label, for example `enqueue()`.
 */
export function memberLabel(member: IDocSymbol): string {
  return member.signatures === undefined || member.signatures.length === 0
    ? member.name
    : `${member.name}()`;
}
