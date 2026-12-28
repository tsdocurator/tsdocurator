/**
 * @fileoverview
 * @summary The constants that the templates share.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { SYMBOL_KIND } from '@tsdocurator/core/model';

import type { TSymbolGroup } from '../site.types.ts';

/**
 * @summary The export groups of a module page and of the sidebar, in order: id, message key of the label, icon and kinds.
 * @type {readonly TSymbolGroup[]}
 */
export const EXPORT_GROUPS: readonly TSymbolGroup[] = Object.freeze<TSymbolGroup[]>([
  ['classes', 'group.classes', 'class', [SYMBOL_KIND.CLASS]],
  ['interfaces', 'group.interfaces', 'interface', [SYMBOL_KIND.INTERFACE]],
  [
    'functions',
    'group.functions',
    'function',
    [SYMBOL_KIND.FUNCTION, SYMBOL_KIND.GENERATOR, SYMBOL_KIND.DECORATOR],
  ],
  [
    'type-aliases',
    'group.typeAliases',
    'type-alias',
    [SYMBOL_KIND.TYPE_ALIAS, SYMBOL_KIND.UNION, SYMBOL_KIND.OBJECT],
  ],
  ['enums', 'group.enums', 'enum', [SYMBOL_KIND.ENUM]],
  ['namespaces', 'group.namespaces', 'namespace', [SYMBOL_KIND.NAMESPACE]],
  ['variables', 'group.variables', 'variable', [SYMBOL_KIND.VARIABLE, SYMBOL_KIND.ARRAY]],
]);
