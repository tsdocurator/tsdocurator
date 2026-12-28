/**
 * @fileoverview
 * @summary The constants of the reader of signatures.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { TModifier } from '../../model/model.types.ts';

/**
 * @summary The order of the modifiers in a symbol, the order of the {@linkcode TModifier} type.
 * @type {readonly TModifier[]}
 */
export const MODIFIER_ORDER: readonly TModifier[] = Object.freeze([
  'private',
  'protected',
  'public',
  'static',
  'readonly',
  'abstract',
  'async',
  'exported',
]);
