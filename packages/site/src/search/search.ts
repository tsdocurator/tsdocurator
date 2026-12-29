/**
 * @fileoverview
 * @summary Builds the search index of a site: one compact table of every package, module, symbol, member and site page.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { PROJECT_STATUS, SYMBOL_KIND } from '@tsdocurator/core/model';
import { commentMarkdownText, slugify } from '@tsdocurator/resources';

import { scriptJson } from '../html/index.ts';
import { shownSymbols } from '../javadoc-pages/index.ts';
import { moduleTitle } from '../module-tree/index.ts';
import { moduleKindOf } from '../page-context/index.ts';
import { exampleAnchor } from '../plan/index.ts';
import { lineText, resourceTitle } from '../resource-i18n/index.ts';
import { renderResource } from '../resource-pages/index.ts';
import type { ISiteContext } from '../site.types.ts';
import type {
  IPackedSearchIndex,
  ISearchIndex,
  TPackedEntry,
  TPackedPage,
  TSearchEntry,
} from './search.types.ts';
import { table } from './search.utils.ts';

/**
 * @summary Builds the search index of a site.
 *
 * @description
 * The index starts with the documented packages, the module pages and the site pages (Hierarchy,
 * Deprecated, Index, the local-server guide). Then come every symbol and every member that the
 * pages show. A member has its owner, so "PriorityQueue peek" and "Queue.pe" find it.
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
  const entries: TSearchEntry[] = [];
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
    if (project.status === PROJECT_STATUS.DOCUMENTED) {
      add(project.info.name, '', SYMBOL_KIND.PACKAGE, plan.projectPath(project), project.info.name);
    }
  }
  for (const [id, page] of plan.modules) {
    if (id !== page.project.info.name) {
      add(
        moduleTitle(page.project, id),
        '',
        moduleKindOf(page.record?.file),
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
  // A search finds a resource by its title, and each of its sections by its heading.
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
  // A search finds an example by its title. The example belongs to the module of its page.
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
      entry.owner,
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
 * @summary Packs a search index. Folders and owners become tables. A row leaves out the values that
 * are the same as in the row before it, and a page leaves out the name of its symbol.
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
  const entries = index.entries.map(([name, owner, kind, page, anchor, place]): TPackedEntry => {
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
    pages: index.pages.map((path, page): TPackedPage => {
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
  const json = scriptJson(packSearchIndex(buildSearchIndex(site)));
  return `(globalThis.__TDC__ = globalThis.__TDC__ || {}).search = ${json};\n`;
}
