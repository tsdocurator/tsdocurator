/**
 * @fileoverview
 * @summary Leaves out what a user of a library cannot import, or must not use (`visibility: 'public'`).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type {
  IDocModel,
  IDocSymbol,
  IProjectModel,
  TModuleId,
  TSymbolRef,
} from '@tsdocurator/core/model';

import { withoutIds } from '../protected/index.ts';

/**
 * @summary Which parts of a library a site shows.
 * @public
 */
export type TVisibility = 'public' | 'all';

/**
 * @summary Tells if a project has entry points, so its users can import only a part of it.
 * @param {IProjectModel | undefined} project The project.
 * @returns {boolean} `true` for a library.
 */
function hasEntries(project: IProjectModel | undefined): boolean {
  return (project?.tree?.imports ?? []).length > 0;
}

/**
 * @summary Returns the model of the parts that a site shows.
 *
 * @description
 * With `public`, the function removes what the table of this file says, and every reference to
 * it: the exports of a module, the members of a class and the other modules of a symbol. A type
 * in a signature keeps its name, with no link. A comment that a public member has from an
 * internal one stays.
 *
 * @example
 * Example 1: The symbols that a user can import
 * ```ts
 * Object.keys(visibleModel(model, 'public').symbols).length;
 * ```
 *
 * @example
 * Example 2: Every symbol
 * ```ts
 * visibleModel(model, 'all') === model; // true
 * ```
 *
 * @param {IDocModel} model The linked model.
 * @param {TVisibility} visibility The parts to show.
 * @returns {IDocModel} The model. The one that you give does not change.
 *
 * @public
 */
export function visibleModel(model: IDocModel, visibility: TVisibility): IDocModel {
  if (visibility === 'all') {
    return model;
  }
  const projects = new Map(model.projects.map((project) => [project.info.name, project]));
  const modules = new Set<TModuleId>();
  for (const project of model.projects.filter(hasEntries)) {
    for (const record of Object.values(project.tree?.modules ?? {})) {
      if (
        record.visibility === 'internal' ||
        (record.kind !== 'entry' && record.kind !== 'barrel')
      ) {
        modules.add(record.id);
      }
    }
  }
  const known = new Map<TSymbolRef, boolean>();
  const isHidden = (symbol: IDocSymbol): boolean => {
    let hidden = known.get(symbol.id);
    if (hidden === undefined) {
      const parent = symbol.parent === undefined ? undefined : model.symbols[symbol.parent];
      const { reason } = symbol.page;
      hidden =
        symbol.doc?.blocks.some((block) => block.canonicalName === 'internal') === true ||
        (reason !== 'entry' &&
          reason !== 'namespace' &&
          hasEntries(projects.get(symbol.project))) ||
        (parent !== undefined && isHidden(parent));
      known.set(symbol.id, hidden);
    }
    return hidden;
  };
  const symbols = new Set(
    Object.values(model.symbols)
      .filter(isHidden)
      .map((symbol) => symbol.id),
  );
  return {
    ...model,
    ...withoutIds(model, { projects: new Set(), modules, symbols }, () => false, true),
  };
}
