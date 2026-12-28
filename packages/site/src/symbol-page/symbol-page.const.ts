/**
 * @fileoverview
 * @summary The constants of the page of a symbol.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { SYMBOL_KIND } from '@tsdocurator/core/model';

import type { TSymbolGroup } from '../site.types.ts';

/**
 * @summary The member groups of a symbol page, in order: id, message key of the label, icon and kinds.
 * @type {readonly TSymbolGroup[]}
 */
export const MEMBER_GROUPS: readonly TSymbolGroup[] = Object.freeze<TSymbolGroup[]>([
  ['constructors', 'group.constructors', 'constructor', [SYMBOL_KIND.CONSTRUCTOR]],
  ['properties', 'group.properties', 'field', [SYMBOL_KIND.FIELD]],
  ['accessors', 'group.accessors', 'accessor', [SYMBOL_KIND.ACCESSOR]],
  ['methods', 'group.methods', 'method', [SYMBOL_KIND.METHOD, SYMBOL_KIND.GENERATOR]],
  ['enum-members', 'group.members', 'enum-member', [SYMBOL_KIND.ENUM_MEMBER]],
  [
    'namespace-members',
    'group.members',
    'namespace',
    [
      SYMBOL_KIND.FUNCTION,
      SYMBOL_KIND.CLASS,
      SYMBOL_KIND.INTERFACE,
      SYMBOL_KIND.TYPE_ALIAS,
      SYMBOL_KIND.UNION,
      SYMBOL_KIND.OBJECT,
      SYMBOL_KIND.ENUM,
      SYMBOL_KIND.VARIABLE,
      SYMBOL_KIND.ARRAY,
      SYMBOL_KIND.NAMESPACE,
      SYMBOL_KIND.DECORATOR,
    ],
  ],
]);
