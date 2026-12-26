/**
 * @fileoverview
 * @summary Builds the search index of a site: one compact table of every package, module, symbol, member and site page.
 * @description
 * The index is a classic script, `<version>/data/search/<locale>.js`, so it loads from
 * `file://` too, and the search worker loads it with `importScripts`. It adds
 * `globalThis.__AJD__.search` with the tables that `assets/js/search-core.js` reads:
 *
 * ```text
 *   { prefix, kinds[], pages[], places[], entries[[name, owner, kind, page, anchor, place]] }
 * ```
 *
 * Kinds, pages and places are tables, and entries point into them, so a page path or a
 * module id is written once. The summaries are not in the index: the results read them
 * from the hover-card data, which the page loads anyway. Private members are not in the
 * index, as on the pages (P-008, R-20).
 *
 * @example
 * Write the index of a site
 * ```ts
 * files.set(`${plan.version}/data/search/${locale}.js`, searchIndexScript(site));
 * ```
 * @author MathAid
 */

import { shownSymbols } from './javadoc-pages.ts';
import type { ISiteContext } from './pages.ts';
import { renderResource } from './resource-pages.ts';

/**
 * @summary One row of the search index: name, owner, kind, page, anchor and place.
 * @public
 */
export type SearchEntry = readonly [
  name: string,
  owner: string,
  kind: number,
  page: number,
  anchor: string,
  place: number,
];

/**
 * @summary The search index of a site, as the search core reads it.
 * @public
 */
export interface ISearchIndex {
  /** The version and locale folder of the pages, for example `1.0.0/en`. Page paths are relative to it. */
  readonly prefix: string;
  /** The kinds of the entries: icon names such as `class` or `page`. */
  readonly kinds: readonly string[];
  /** The paths of the pages, relative to `prefix`. */
  readonly pages: readonly string[];
  /** The module ids and package names that the entries belong to. */
  readonly places: readonly string[];
  /** The entries. */
  readonly entries: readonly SearchEntry[];
}

/**
 * @summary Makes a table that gives each new value the next position.
 * @returns {{ list: string[], at: (value: string) => number }} The values in order, and a function that returns the position of a value, adding it when it is new.
 */
function table(): {
  /** The values, in order. */
  readonly list: string[];
  /** Returns the position of a value, and adds the value when it is new. */
  readonly at: (value: string) => number;
} {
  const list: string[] = [];
  const positions = new Map<string, number>();
  return {
    list,
    at: (value) => {
      let position = positions.get(value);
      if (position === undefined) {
        position = list.length;
        list.push(value);
        positions.set(value, position);
      }
      return position;
    },
  };
}

/**
 * @summary Builds the search index of a site.
 *
 * @description
 * The index has, in this order: the documented packages, the module pages, the site pages
 * (Hierarchy, Deprecated, Index, the local-server guide), then every symbol and member that
 * the pages show. A member has its owner, so "PriorityQueue peek" and "Queue.pe" find it.
 *
 * @example
 * Example 1: Count the entries
 * ```ts
 * buildSearchIndex(site).entries.length;
 * ```
 *
 * @example
 * Example 2: The path of the first entry
 * ```ts
 * const index = buildSearchIndex(site);
 * `${index.prefix}/${index.pages[index.entries[0]![3]]}`;
 * ```
 *
 * @param {ISiteContext} site The site.
 * @returns {ISearchIndex} The index.
 *
 * @public
 */
export function buildSearchIndex(site: ISiteContext): ISearchIndex {
  const { plan, model } = site;
  const prefix = `${plan.prefix}/`;
  const kinds = table();
  const pages = table();
  const places = table();
  const entries: SearchEntry[] = [];
  const add = (name: string, owner: string, kind: string, path: string, place: string): void => {
    const [page = '', anchor = ''] = path.split('#');
    entries.push([
      name,
      owner,
      kinds.at(kind),
      pages.at(page.startsWith(prefix) ? page.slice(prefix.length) : page),
      anchor,
      places.at(place),
    ]);
  };
  for (const project of model.projects) {
    if (project.status === 'documented') {
      add(project.info.name, '', 'package', plan.projectPath(project), project.info.name);
    }
  }
  for (const [id, page] of plan.modules) {
    if (id !== page.project.info.name) {
      const kind = page.record?.file?.endsWith('.js') === true ? 'module-js' : 'module-ts';
      add(
        page.record?.importPath ?? page.record?.file ?? id,
        '',
        kind,
        page.path,
        page.project.info.name,
      );
    }
  }
  const sitePages: ReadonlyArray<readonly [string, string]> = [
    ['tree.title', plan.tree],
    ['deprecated.title', plan.deprecated],
    ['index.title', plan.index],
    ['guide.title', plan.guide],
    ...(plan.resourceIndex === undefined ? [] : [['resources.title', plan.resourceIndex] as const]),
  ];
  for (const [key, path] of sitePages) {
    add(site.i18n.text(key), '', 'page', path, site.title);
  }
  // A resource is found by its title, and each of its sections by its heading.
  for (const page of plan.resources.values()) {
    const { resource } = page;
    add(resource.title, '', 'resource', page.path, resource.path);
    for (const heading of renderResource(site, page).headings) {
      if (heading.level === 2 || heading.level === 3) {
        add(heading.text, resource.title, 'section', `${page.path}#${heading.id}`, resource.path);
      }
    }
  }
  for (const entry of shownSymbols(site)) {
    const member = entry.symbol !== entry.top;
    add(
      member ? entry.symbol.name : entry.symbol.page.name,
      member ? entry.top.page.name : '',
      entry.symbol.kind,
      entry.path,
      entry.symbol.page.module,
    );
  }
  return {
    prefix: plan.prefix,
    kinds: kinds.list,
    pages: pages.list,
    places: places.list,
    entries,
  };
}

/**
 * @summary Writes the search index of a site as a classic script.
 *
 * @description
 * The script adds the index to `globalThis.__AJD__.search`. It uses `globalThis`, so it
 * works on a page and in a worker. A `<` in a name is escaped, so the data cannot close a
 * script element.
 *
 * @example
 * Example 1: The file of the default locale
 * ```ts
 * files.set(`${plan.version}/data/search/en.js`, searchIndexScript(site));
 * ```
 *
 * @example
 * Example 2: The size of the index
 * ```ts
 * searchIndexScript(site).length;
 * ```
 *
 * @param {ISiteContext} site The site.
 * @returns {string} The script.
 *
 * @public
 */
export function searchIndexScript(site: ISiteContext): string {
  const json = JSON.stringify(buildSearchIndex(site)).replace(/</g, '\\u003c');
  return `(globalThis.__AJD__ = globalThis.__AJD__ || {}).search = ${json};\n`;
}
