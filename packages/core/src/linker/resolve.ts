/**
 * @fileoverview
 * @summary Resolves a reference such as `@fx/lib!Queue#peek` against a linked model: for `{@link}` tags in resources, which have no TypeScript program.
 * @description
 * The linker resolves the references of doc comments while it builds the model. A resource
 * (a Markdown file) is read after that, so its references go through this function, with
 * the same rules as the linker uses when the checker does not help:
 *
 * ```text
 *   "@fx/lib!Queue#peek"   module "@fx/lib", its export Queue, the member peek
 *   "@fx/lib!"             the module "@fx/lib"
 *   "Queue.peek"           the unique top-level Queue of the workspace, its member peek
 *   "https://example.com"  a web address
 * ```
 *
 * @example
 * Resolve a reference of a README
 * ```ts
 * resolveReference(model, 'Queue#peek').target; // { ref: '@fx/lib:Queue#peek' }
 * ```
 * @author MathAid
 */

import { parseReference } from '../doctree/reference.ts';
import type { IDocModel, ILinkTarget, TSymbolRef } from '../model/index.ts';

/**
 * @summary The result of {@linkcode resolveReference}.
 * @public
 */
export interface IResolvedReference {
  /** The target, when exactly one was found. */
  readonly target?: ILinkTarget;
  /** The candidates, when more than one top-level symbol has the name. */
  readonly ambiguous?: readonly TSymbolRef[];
}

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
function descend(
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

/**
 * @summary Resolves the text of a reference against a linked model.
 *
 * @description
 * The function parses the text as a TSDoc declaration reference. With an import path, it
 * finds the module in the module trees of the projects, then the export and its members.
 * With no import path, it looks for a top-level symbol with the first name, or a name that
 * an entry point exports: first in the given project, then in the whole workspace. A name that more than one symbol has is
 * ambiguous: the result lists the candidates and has no target.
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
          record.kind === 'entry'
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
