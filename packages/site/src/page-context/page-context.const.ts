/**
 * @fileoverview
 * @summary The constants that the templates share.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { TSymbolGroup } from '../site.types.ts';

/**
 * @summary The export groups of a module page and of the sidebar, in order: id, message key of the label, icon and kinds.
 * @type {readonly TSymbolGroup[]}
 */
export const EXPORT_GROUPS: readonly TSymbolGroup[] = Object.freeze<TSymbolGroup[]>([
  ['classes', 'group.classes', 'class', ['class']],
  ['interfaces', 'group.interfaces', 'interface', ['interface']],
  ['functions', 'group.functions', 'function', ['function', 'generator', 'decorator']],
  ['type-aliases', 'group.typeAliases', 'type-alias', ['type-alias', 'union', 'object']],
  ['enums', 'group.enums', 'enum', ['enum']],
  ['namespaces', 'group.namespaces', 'namespace', ['namespace']],
  ['variables', 'group.variables', 'variable', ['variable', 'array']],
]);
