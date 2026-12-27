/**
 * @fileoverview
 * @summary Builds the search index of a site: one compact table of every package, module, symbol, member and site page.
 * @description
 * The index is a classic script, `<version>/data/search/<locale>.js`, so it loads from
 * `file://` too, and the search worker loads it with `importScripts`. It adds
 * `globalThis.__TDC__.search` with the tables that `assets/js/search-core.js` reads:
 *
 * ```text
 *   { prefix, kinds[], pages[], places[], entries[[name, owner, kind, page, anchor, place]] }
 * ```
 *
 * Kinds, pages and places are tables, and entries point into them, so a page path or a
 * module id is written once. The script has a packed form of the index (`packSearchIndex`),
 * which `prepare` of `search-core.js` unpacks before the first query. The summaries are not in the index: the results read them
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

import { commentMarkdownText, slugify } from '@tsdocurator/resources';

import { shownSymbols } from './javadoc-pages.ts';
import { moduleTitle } from './module-tree.ts';
import type { ISiteContext } from './pages.ts';
import { exampleAnchor } from './plan.ts';
import { lineText, resourceTitle } from './resource-i18n.ts';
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
      add(moduleTitle(page.project, id), '', kind, page.path, page.project.info.name);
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
    const title = resourceTitle(site.i18n, resource).text;
    add(title, '', 'resource', page.path, resource.path);
    for (const heading of renderResource(site, page).headings) {
      if (heading.level === 2 || heading.level === 3) {
        add(heading.text, title, 'section', `${page.path}#${heading.id}`, resource.path);
      }
    }
  }
  // An example is found by its title, and belongs to the module of its page.
  for (const [id, files] of plan.examples) {
    const page = plan.modules.get(id);
    for (const file of files) {
      for (const example of file.examples) {
        const path = `${page?.path ?? ''}#${exampleAnchor(example.id)}`;
        const title = lineText(site.i18n, file.path, example.title).markdown;
        add(commentMarkdownText(title, []), '', 'example', path, id);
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
 * @summary One row of a packed search index: `[name, kind]`, then what differs from the row before it.
 * @description
 * | Row                                      | Means                                             |
 * | ---------------------------------------- | ------------------------------------------------- |
 * | `[name, kind]`                           | the owner, the page and the place of the last row |
 * | `[name, kind, anchor]`                   | the same, with an anchor that is not the usual one |
 * | `[name, kind, owner, page, place]`       | all three are new                                 |
 * | `[name, kind, owner, page, place, anchor]` | all three, and the anchor                       |
 *
 * The usual anchor of a row with an owner is its name, and a row with no owner has none. The
 * anchor `1` means the slug of the name, for the headings of documents.
 * @public
 */
export type PackedEntry = ReadonlyArray<string | number>;

/**
 * @summary One page of a packed search index: its folder, and its file name when no other part of the index has it.
 * @description
 * | Form             | The file                                                       |
 * | ---------------- | -------------------------------------------------------------- |
 * | `folder`         | has the name of the first entry of the page, as a symbol page has |
 * | `[folder]`       | `index.html`                                                   |
 * | `[folder, name]` | has another name, for example of a document                    |
 * @public
 */
export type PackedPage = number | readonly [folder: number, name?: string];

/**
 * @summary The search index as the script has it, with no text twice.
 * @public
 */
export interface IPackedSearchIndex {
  /** The version and locale folder of the pages. */
  readonly prefix: string;
  /** The kinds of the entries. */
  readonly kinds: readonly string[];
  /** The folders of the pages, relative to `prefix`, each with a `/` at its end. */
  readonly folders: readonly string[];
  /** The pages, with no `.html`. */
  readonly pages: readonly PackedPage[];
  /** The module ids and package names. */
  readonly places: readonly string[];
  /** The owners of members and headings. The first is the empty owner. */
  readonly owners: readonly string[];
  /** The rows. */
  readonly entries: readonly PackedEntry[];
}

/**
 * @summary Packs a search index: folders and owners become tables, a row leaves out what it shares with the row before it, and a page leaves out the name of its symbol.
 *
 * @description
 * On the WebKrnl docs the packed index has about a third of the size. The function
 * `prepare` of `assets/js/search-core.js` makes the full index again.
 *
 * @example
 * Example 1: The members of one class
 * ```ts
 * packSearchIndex(index).entries; // [['Queue', 3, 0, 12, 4], ['peek', 5, 1, 12, 4], ['size', 6], ...]
 * ```
 *
 * @example
 * Example 2: The size of the script
 * ```ts
 * JSON.stringify(packSearchIndex(buildSearchIndex(site))).length;
 * ```
 *
 * @param {ISearchIndex} index The index.
 * @returns {IPackedSearchIndex} The packed index.
 *
 * @public
 */
export function packSearchIndex(index: ISearchIndex): IPackedSearchIndex {
  const folders = table();
  const owners = table();
  owners.at('');
  const firstNames = new Map<number, string>();
  for (const [name, , , page] of index.entries) {
    if (!firstNames.has(page)) {
      firstNames.set(page, name);
    }
  }
  let last: readonly [owner: number, page: number, place: number] = [-1, -1, -1];
  const entries = index.entries.map(([name, owner, kind, page, anchor, place]): PackedEntry => {
    const next = [owners.at(owner), page, place] as const;
    const same = next.every((value, position) => value === last[position]);
    last = next;
    const row: Array<string | number> = same ? [name, kind] : [name, kind, ...next];
    if (anchor !== (owner === '' ? '' : name)) {
      row.push(anchor === slugify(name) ? 1 : anchor);
    }
    return row;
  });
  return {
    prefix: index.prefix,
    kinds: index.kinds,
    folders: folders.list,
    pages: index.pages.map((path, page): PackedPage => {
      const slash = path.lastIndexOf('/') + 1;
      const folder = folders.at(path.slice(0, slash));
      const name = path.slice(slash).replace(/\.html$/, '');
      if (name === 'index') {
        return [folder];
      }
      return name === firstNames.get(page) ? folder : [folder, name];
    }),
    places: index.places,
    owners: owners.list,
    entries,
  };
}

/**
 * @summary Writes the search index of a site as a classic script.
 *
 * @description
 * The script adds the index to `globalThis.__TDC__.search`. It uses `globalThis`, so it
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
  const json = JSON.stringify(packSearchIndex(buildSearchIndex(site))).replace(/</g, '\\u003c');
  return `(globalThis.__TDC__ = globalThis.__TDC__ || {}).search = ${json};\n`;
}
