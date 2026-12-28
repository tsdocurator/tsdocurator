/**
 * @fileoverview
 * @summary The helpers of the pages of a package that Javadoc has too.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { IDocSymbol, IProjectModel } from '@tsdocurator/core/model';

import { isPrivate } from '../plan/index.ts';
import type { ISiteContext } from '../site.types.ts';
import { anchorFor } from '../urls/index.ts';
import { compareVersions } from '../versions/index.ts';
import type { IShownSymbol, ISinceOrder } from './javadoc-pages.types.ts';

/**
 * @summary Lists every symbol and member that the site shows, in model order.
 * @param {ISiteContext} site The site.
 * @returns {IShownSymbol[]} The symbols.
 * @internal
 */
export function shownSymbols(site: ISiteContext): IShownSymbol[] {
  const shown: IShownSymbol[] = [];
  const visit = (symbol: IDocSymbol, top: IDocSymbol, owner: string): void => {
    const path = site.plan.pathOf({ ref: symbol.id });
    if (path === undefined || isPrivate(symbol)) {
      return;
    }
    shown.push({ symbol, top, owner, path, project: symbol.project });
    const name = symbol === top ? symbol.page.name : `${owner}.${symbol.name}`;
    for (const ref of symbol.members ?? []) {
      const member = site.model.symbols[ref];
      if (member !== undefined) {
        visit(member, top, name);
      }
    }
  };
  for (const page of site.plan.symbols.values()) {
    visit(page.symbol, page.symbol, '');
  }
  return shown;
}

/**
 * @summary Returns the name of a symbol in a list: the page name, or `Owner.member` for a member.
 * @param {IShownSymbol} entry The symbol.
 * @returns {string} The name.
 */
export function qualifiedName(entry: IShownSymbol): string {
  return entry.symbol === entry.top
    ? entry.symbol.page.name
    : `${entry.owner}.${entry.symbol.name}`;
}

/**
 * @summary Returns the documented projects that have symbols in a list, in the order of the model.
 * @param {ISiteContext} site The site.
 * @param {readonly IShownSymbol[]} entries The symbols.
 * @returns {IProjectModel[]} The projects.
 */
export function projectsOf(site: ISiteContext, entries: readonly IShownSymbol[]): IProjectModel[] {
  const names = new Set(entries.map((entry) => entry.project));
  return site.model.projects.filter((project) => names.has(project.info.name));
}

/**
 * @summary Returns the anchor of the section of a package on a site page.
 * @param {string} name The package name.
 * @returns {string} The anchor, for example `p-~40fx~2flib`.
 * @public
 */
export function packageAnchor(name: string): string {
  return `p-${anchorFor(name)}`;
}

/**
 * @summary Returns the letter group of a name for the index: an upper-case letter, or `#` for other first characters.
 * @param {string} name The name.
 * @returns {string} The group.
 */
export function letterOf(name: string): string {
  const first = [...name.replace(/^[_$#"]+/, '')][0]?.toUpperCase() ?? '#';
  return /^\p{Lu}$/u.test(first) ? first : '#';
}

/**
 * @summary Puts the versions of the `@since` tags in order, for the filter of the A–Z index.
 * @description
 * A member with no tag has the version of its parent, because it is not older. The function
 * reads the version at the start of the text, so `1.2.0 for browsers` is `1.2.0`. A text with
 * no version at its start is not in the filter.
 * @param {ISiteContext} site The site.
 * @param {readonly IShownSymbol[]} entries The names of the index.
 * @returns {ISinceOrder} The versions, and the place of each symbol.
 */
export function sinceOrder(site: ISiteContext, entries: readonly IShownSymbol[]): ISinceOrder {
  const versionOf = (symbol: IDocSymbol): string | undefined => {
    for (
      let current: IDocSymbol | undefined = symbol;
      current !== undefined;
      current = current.parent === undefined ? undefined : site.model.symbols[current.parent]
    ) {
      if (current.since !== undefined) {
        return /^v?(\d+(?:\.\d+)*(?:-[0-9A-Za-z.-]+)?)(?=\s|$)/.exec(current.since.trim())?.[1];
      }
    }
    return undefined;
  };
  const versions = [...new Set(entries.flatMap((entry) => versionOf(entry.symbol) ?? []))].sort(
    compareVersions,
  );
  return {
    versions,
    rankOf: (symbol) => {
      const version = versionOf(symbol);
      return version === undefined ? 0 : versions.indexOf(version) + 1;
    },
  };
}

/**
 * @summary Returns the symbols above a member, the top-level symbol first.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} symbol The member.
 * @returns {IDocSymbol[]} The parents. Empty for a top-level symbol.
 */
export function parentsOf(site: ISiteContext, symbol: IDocSymbol): IDocSymbol[] {
  const parents: IDocSymbol[] = [];
  let parent = symbol.parent === undefined ? undefined : site.model.symbols[symbol.parent];
  while (parent !== undefined) {
    parents.unshift(parent);
    parent = parent.parent === undefined ? undefined : site.model.symbols[parent.parent];
  }
  return parents;
}
