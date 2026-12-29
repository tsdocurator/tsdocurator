/**
 * @fileoverview
 * @summary Resolves a reference such as `@fx/lib!Queue#peek` against a linked model: for `{@link}` tags in resources, which have no TypeScript program.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { parseReference } from '../../doctree/reference/index.ts';
import type { IDocModel, TSymbolRef } from '../../model/linked/linked.types.ts';
import { MODULE_KIND } from '../../model/workspace/workspace.const.ts';
import type { IResolvedReference } from './resolve.types.ts';
import { descend } from './resolve.utils.ts';

/**
 * @summary Resolves the text of a reference against a linked model.
 *
 * @description
 * The function parses the text as a TSDoc declaration reference. With an import path, it finds the
 * module in the module trees of the projects, then the export and its members. With no import path,
 * it looks for a top-level symbol with the first name, or for a name that an entry point exports.
 * It looks in the given project first, then in the whole workspace. A name that more than one
 * symbol has is ambiguous. The result then lists the candidates and has no target.
 *
 * Use it for references that are not in a doc comment, such as the `{@link}` tags of a
 * README or of a guide.
 *
 * @example
 * Example 1: A symbol by its name
 * ```ts
 * resolveReference(model, 'PriorityQueue').target?.ref; // '@fx/lib:PriorityQueue'
 * ```
 *
 * @example
 * Example 2: A module, and a web address
 * ```ts
 * resolveReference(model, '@fx/lib!').target; // { module: '@fx/lib' }
 * resolveReference(model, 'https://example.com').target; // { url: 'https://example.com' }
 * ```
 *
 * @example
 * Example 3: Prefer the project of a package README
 * ```ts
 * resolveReference(model, 'limit', '@fx/lib-barrels');
 * ```
 *
 * @param {IDocModel} model The linked model.
 * @param {string} text The reference, such as `@fx/lib!Queue#peek` or `Queue.peek`.
 * @param {string} [project] The project to look in first, for a name with no import path.
 * @returns {IResolvedReference} The target, the candidates, or an empty object.
 *
 * @public
 */
export function resolveReference(
  model: IDocModel,
  text: string,
  project?: string,
): IResolvedReference {
  const reference = parseReference(text).reference;
  if (reference === undefined) {
    return {};
  }
  if (reference.url !== undefined) {
    return { target: { url: reference.url } };
  }
  const [first, ...rest] = reference.path;
  if (reference.importPath !== undefined) {
    for (const each of model.projects) {
      const record = each.tree?.modules[reference.importPath];
      if (record === undefined) {
        continue;
      }
      if (first === undefined) {
        return reference.member === undefined ? { target: { module: record.id } } : {};
      }
      const start = record.exports.find((entry) => entry.name === first)?.target;
      const ref = start === undefined ? undefined : descend(model, start, rest, reference.member);
      return ref === undefined ? {} : { target: { ref } };
    }
    return {};
  }
  if (first === undefined) {
    return {};
  }
  // A reader writes the name that an entry point exports, which can differ from the
  // declared name (`export { clamp as limit }`), so both count.
  const starts = (only?: string): TSymbolRef[] => {
    const found = Object.values(model.symbols)
      .filter((symbol) => symbol.parent === undefined && symbol.name === first)
      .filter((symbol) => only === undefined || symbol.project === only)
      .map((symbol) => symbol.id);
    for (const each of model.projects) {
      if (only !== undefined && each.info.name !== only) {
        continue;
      }
      for (const record of Object.values(each.tree?.modules ?? {})) {
        const target =
          record.kind === MODULE_KIND.ENTRY
            ? record.exports.find((entry) => entry.name === first)?.target
            : undefined;
        if (target !== undefined) {
          found.push(target);
        }
      }
    }
    return found;
  };
  for (const candidates of [project === undefined ? [] : starts(project), starts()]) {
    const refs = [
      ...new Set(candidates.map((start) => descend(model, start, rest, reference.member))),
    ].filter((ref): ref is TSymbolRef => ref !== undefined);
    if (refs.length === 1) {
      return { target: { ref: refs[0] as TSymbolRef } };
    }
    if (refs.length > 1) {
      return { ambiguous: refs };
    }
  }
  return {};
}
