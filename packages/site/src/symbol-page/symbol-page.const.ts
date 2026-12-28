/**
 * @fileoverview
 * @summary The constants of the page of a symbol.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { TSymbolGroup } from '../site.types.ts';

/**
 * @summary The member groups of a symbol page, in order: id, message key of the label, icon and kinds.
 * @type {readonly TSymbolGroup[]}
 */
export const MEMBER_GROUPS: readonly TSymbolGroup[] = Object.freeze<TSymbolGroup[]>([
  ['constructors', 'group.constructors', 'constructor', ['constructor']],
  ['properties', 'group.properties', 'field', ['field']],
  ['accessors', 'group.accessors', 'accessor', ['accessor']],
  ['methods', 'group.methods', 'method', ['method', 'generator']],
  ['enum-members', 'group.members', 'enum-member', ['enum-member']],
  [
    'namespace-members',
    'group.members',
    'namespace',
    [
      'function',
      'class',
      'interface',
      'type-alias',
      'union',
      'object',
      'enum',
      'variable',
      'array',
      'namespace',
      'decorator',
    ],
  ],
]);

/**
 * @summary The icons of the badges that are not modifiers.
 * @type {Readonly<Record<string, string>>}
 */
export const BADGE_ICONS: Readonly<Record<string, string>> = Object.freeze({
  /** A deprecated symbol. */
  deprecated: 'warning',
  /** A beta symbol. */
  beta: 'info',
  /** An alpha symbol. */
  alpha: 'info',
  /** An experimental symbol. */
  experimental: 'info',
  /** An internal symbol. */
  internal: 'lock',
  /** The version that added the symbol. */
  since: 'since',
});
