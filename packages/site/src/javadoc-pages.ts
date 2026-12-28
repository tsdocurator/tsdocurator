/**
 * @fileoverview
 * @summary The Javadoc pages of the site: the hierarchy trees, the deprecated list, the A–Z index and the "Use" pages (P-022).
 * @description
 * These pages show the whole site from one point of view each. They use the shared layout
 * of `pages.ts` and the relations of `relations.ts`.
 *
 * | Page            | Path                               | Has                                                     |
 * | --------------- | ---------------------------------- | ------------------------------------------------------- |
 * | Tree            | `<version>/<locale>/tree.html`     | the class and interface trees of each package           |
 * | Deprecated      | `<version>/<locale>/deprecated.html` | the deprecated symbols and members of each package    |
 * | Index           | `<version>/<locale>/index-all.html`  | every symbol and member, A to Z, with its summary     |
 * | Use             | `<module folder>/~use/<name>.html` | the symbols that use a type, by the kind of use         |
 *
 * Private members are not in these pages, as on the symbol pages.
 *
 * @example
 * Write the index page
 * ```ts
 * files.set(site.plan.index, indexPage(site));
 * ```
 * @author MathAid
 */

import type { IDocSymbol, IProjectModel, TSymbolRef } from '@tsdocurator/core/model';

import { escapeHtml, escapeUrl } from './html.ts';
import {
  docFileOf,
  docOf,
  heritageLinkHtml,
  icon,
  layout,
  renderContext,
  titleHtml,
  type ISiteContext,
  type ITocEntry,
} from './pages.ts';
import { isPrivate } from './plan.ts';
import type { TUseKind } from './relations.ts';
import { blocksOf, inlineHtml, shortSummaryHtml } from './render-doc.ts';
import { anchorFor, relativeUrl } from './urls.ts';
import { compareVersions } from './versions.ts';

/**
 * @summary The sections of a "Use" page, in order: the kind of use and the message key of its title.
 * @type {ReadonlyArray<[TUseKind, string]>}
 */
const USE_SECTIONS: ReadonlyArray<readonly [kind: TUseKind, title: string]> = [
  ['heritage', 'use.heritage'],
  ['parameter', 'use.parameter'],
  ['return', 'use.return'],
  ['member', 'use.member'],
  ['definition', 'use.definition'],
];

/**
 * @summary One symbol or member that the site shows, with its page path.
 * @internal
 */
export interface IShownSymbol {
  /** The symbol. */
  readonly symbol: IDocSymbol;
  /** The top-level symbol of its page. The symbol itself for a top-level symbol. */
  readonly top: IDocSymbol;
  /** The names above a member, such as `Queue`, or `IQueueControl.commands` for a member of an object type. Empty for a top-level symbol. */
  readonly owner: string;
  /** The output path of its page, with an anchor for a member. */
  readonly path: string;
  /** The project of the symbol. */
  readonly project: string;
}

/**
 * @summary The roots of a tree that extend the same type from outside the workspace.
 */
interface IOutsideGroup {
  /** The HTML of the outside type, for example `<code>Error</code>`. */
  readonly label: string;
  /** The HTML of the trees under it. */
  readonly trees: string[];
}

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
function qualifiedName(entry: IShownSymbol): string {
  return entry.symbol === entry.top
    ? entry.symbol.page.name
    : `${entry.owner}.${entry.symbol.name}`;
}

/**
 * @summary Writes a link to a shown symbol, with its kind icon, from a page.
 * @param {string} path The output path of the page.
 * @param {IShownSymbol} entry The symbol.
 * @param {string} [label] The name to show. Default: the qualified name.
 * @returns {string} The HTML.
 */
function entryLink(path: string, entry: IShownSymbol, label = qualifiedName(entry)): string {
  return `<a href="${escapeUrl(relativeUrl(path, entry.path))}">${icon(entry.symbol.kind, true)}<code>${escapeHtml(label)}</code></a>`;
}

/**
 * @summary Returns the documented projects that have symbols in a list, in the order of the model.
 * @param {ISiteContext} site The site.
 * @param {readonly IShownSymbol[]} entries The symbols.
 * @returns {IProjectModel[]} The projects.
 */
function projectsOf(site: ISiteContext, entries: readonly IShownSymbol[]): IProjectModel[] {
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
 * @summary Writes the hierarchy page: for each package, the tree of its classes and the tree of its interfaces.
 *
 * @description
 * A root of a class tree is a class with no base class in the workspace. When the class
 * extends a type from outside, such as `Error`, the root shows that type. Under each class
 * are its direct subclasses, also those of other packages. An interface with two base
 * interfaces shows under both, as in Javadoc.
 *
 * @example
 * Example 1: Write the page
 * ```ts
 * files.set(site.plan.tree, treePage(site));
 * ```
 *
 * @example
 * Example 2: Link to the trees of one package
 * ```ts
 * `${site.plan.tree}#${packageAnchor('@fx/lib')}`;
 * ```
 *
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function treePage(site: ISiteContext): string {
  const path = site.plan.tree;
  const relations = site.relations;
  const tops = shownSymbols(site).filter((entry) => entry.symbol === entry.top);
  const byRef = new Map(tops.map((entry) => [entry.symbol.id, entry]));
  const branch = (ref: TSymbolRef, visited: ReadonlySet<TSymbolRef>): string => {
    const entry = byRef.get(ref);
    if (entry === undefined) {
      return '';
    }
    const children = (relations.subtypes.get(ref) ?? [])
      .filter((child) => !visited.has(child))
      .map((child) => branch(child, new Set([...visited, child])))
      .join('');
    return `<li>${entryLink(path, entry, entry.symbol.page.name)}${children === '' ? '' : `<ul>${children}</ul>`}</li>`;
  };
  const sections: string[] = [];
  const toc: ITocEntry[] = [];
  for (const project of projectsOf(site, tops)) {
    const own = tops.filter((entry) => entry.project === project.info.name);
    const trees: string[] = [];
    for (const [kind, title] of [
      ['class', 'tree.classes'],
      ['interface', 'tree.interfaces'],
    ] as const) {
      const roots = own
        .filter((entry) => entry.symbol.kind === kind)
        .filter((entry) =>
          (relations.extends.get(entry.symbol.id) ?? []).every((base) => base.ref === undefined),
        )
        .sort((a, b) => a.symbol.page.name.localeCompare(b.symbol.page.name));
      if (roots.length === 0) {
        continue;
      }
      // Roots with the same outside base, such as `Error`, share one node, as in Javadoc.
      const items: string[] = [];
      const outsideGroups = new Map<string, IOutsideGroup>();
      for (const root of roots) {
        const outside = relations.extends.get(root.symbol.id) ?? [];
        const tree = branch(root.symbol.id, new Set([root.symbol.id]));
        if (outside.length === 0) {
          items.push(tree);
          continue;
        }
        const key = outside.map((base) => base.text).join(', ');
        const group = outsideGroups.get(key) ?? {
          label: outside.map((base) => heritageLinkHtml(site, path, base)).join(', '),
          trees: [],
        };
        group.trees.push(tree);
        outsideGroups.set(key, group);
      }
      for (const group of outsideGroups.values()) {
        items.push(
          `<li><span class="tdc-muted">${group.label}</span><ul>${group.trees.join('')}</ul></li>`,
        );
      }
      trees.push(
        `<h3 class="tdc-block-title">${site.i18n.t(title)}</h3><ul class="tdc-tree">${items.join('')}</ul>`,
      );
    }
    if (trees.length > 0) {
      const id = packageAnchor(project.info.name);
      toc.push({ id, label: project.info.name });
      sections.push(
        `<section id="${escapeHtml(id)}"><h2 class="tdc-section-title">${icon('package')}<code>${escapeHtml(project.info.name)}</code></h2>${trees.join('')}</section>`,
      );
    }
  }
  return layout(site, {
    path,
    title: site.i18n.text('tree.title'),
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      { label: site.i18n.text('tree.title') },
    ],
    main: `<article class="tdc-tree-page">${titleHtml(['hierarchy'], site.i18n.t('tree.title'), '', false)}
${sections.length === 0 ? `<p>${site.i18n.t('tree.empty')}</p>` : sections.join('\n')}
</article>`,
    toc,
  });
}

/**
 * @summary Writes the deprecated list: for each package, the deprecated symbols and members with the text of `@deprecated`.
 *
 * @description
 * The list has one section for each package, so a package page can link to its own part.
 * Each entry links to the symbol and shows what the comment says to use instead.
 *
 * @example
 * Example 1: Write the page
 * ```ts
 * files.set(site.plan.deprecated, deprecatedPage(site));
 * ```
 *
 * @example
 * Example 2: The section of one package
 * ```ts
 * `${site.plan.deprecated}#${packageAnchor('@fx/lib')}`;
 * ```
 *
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function deprecatedPage(site: ISiteContext): string {
  const path = site.plan.deprecated;
  const deprecated = shownSymbols(site).filter(
    (entry) => blocksOf(docOf(site, entry.symbol), 'deprecated').length > 0,
  );
  const toc: ITocEntry[] = [];
  const sections = projectsOf(site, deprecated).map((project) => {
    const id = packageAnchor(project.info.name);
    toc.push({ id, label: project.info.name });
    const rows = deprecated
      .filter((entry) => entry.project === project.info.name)
      .sort((a, b) => qualifiedName(a).localeCompare(qualifiedName(b)))
      .map((entry) => {
        const context = renderContext(site, path, docFileOf(site, entry.symbol));
        const text = blocksOf(docOf(site, entry.symbol), 'deprecated')
          .map((block) => inlineHtml(block.content, context))
          .join('');
        return `<dt>${entryLink(path, entry)}</dt><dd>${text}</dd>`;
      });
    return `<section id="${escapeHtml(id)}"><h2 class="tdc-section-title">${icon('package')}<code>${escapeHtml(project.info.name)}</code></h2><dl class="tdc-entries">${rows.join('')}</dl></section>`;
  });
  return layout(site, {
    path,
    title: site.i18n.text('deprecated.title'),
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      { label: site.i18n.text('deprecated.title') },
    ],
    main: `<article class="tdc-deprecated-page">${titleHtml(['deprecated'], site.i18n.t('deprecated.title'), '', false)}
${sections.length === 0 ? `<p>${site.i18n.t('deprecated.empty')}</p>` : sections.join('\n')}
</article>`,
    toc,
  });
}

/**
 * @summary Returns the letter group of a name for the index: an upper-case letter, or `#` for other first characters.
 * @param {string} name The name.
 * @returns {string} The group.
 */
function letterOf(name: string): string {
  const first = [...name.replace(/^[_$#"]+/, '')][0]?.toUpperCase() ?? '#';
  return /^\p{Lu}$/u.test(first) ? first : '#';
}

/**
 * @summary The versions of the `@since` tags of the site, in order.
 */
interface ISinceOrder {
  /** The versions, the oldest first. */
  readonly versions: readonly string[];
  /** Returns the place of the version of a symbol, from 1, or 0 when the docs do not name one. */
  readonly rankOf: (symbol: IDocSymbol) => number;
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
function sinceOrder(site: ISiteContext, entries: readonly IShownSymbol[]): ISinceOrder {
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
 * @summary Writes the `@since` filter of the A–Z index. It is hidden until the base script starts it.
 * @param {ISiteContext} site The site.
 * @param {readonly string[]} versions The versions, the oldest first.
 * @returns {string} The HTML, or `''` when no name has a version.
 */
function sinceHtml(site: ISiteContext, versions: readonly string[]): string {
  if (versions.length === 0) {
    return '';
  }
  const options = versions
    .map((version, index) => `<option value="${index + 1}">${escapeHtml(version)}</option>`)
    .reverse()
    .join('');
  return `<p class="tdc-since" hidden><label for="tdc-since">${site.i18n.t('since.label')}</label> <select id="tdc-since"><option value="0">${site.i18n.t('since.any')}</option>${options}</select> <span class="tdc-muted" role="status"></span></p>
`;
}

/**
 * @summary Writes the A–Z index: every symbol and member of the site, by name, with its kind, its place and its summary.
 *
 * @description
 * The index groups the names by their first letter, after any `_`, `$` or `#`. A row of
 * letter links leads to each group. A member shows its owner, so `Queue.peek` and
 * `Stack.peek` are two entries.
 *
 * @example
 * Example 1: Write the page
 * ```ts
 * files.set(site.plan.index, indexPage(site));
 * ```
 *
 * @example
 * Example 2: The group of a letter
 * ```ts
 * `${site.plan.index}#letter-P`;
 * ```
 *
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function indexPage(site: ISiteContext): string {
  const path = site.plan.index;
  // A top-level symbol shows its page name, which can be an alias, such as `limit` for `clamp`.
  const shortName = (entry: IShownSymbol): string =>
    entry.symbol === entry.top ? entry.symbol.page.name : entry.symbol.name;
  const entries = shownSymbols(site).sort(
    (a, b) =>
      shortName(a).localeCompare(shortName(b), 'en', { sensitivity: 'base' }) ||
      qualifiedName(a).localeCompare(qualifiedName(b)),
  );
  const groups = new Map<string, IShownSymbol[]>();
  for (const entry of entries) {
    const letter = letterOf(shortName(entry));
    groups.set(letter, [...(groups.get(letter) ?? []), entry]);
  }
  const letters = [...groups.keys()].sort((a, b) =>
    a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b),
  );
  const since = sinceOrder(site, entries);
  const nav = letters
    .map(
      (letter) =>
        `<li><a href="#letter-${letter === '#' ? 'other' : letter}">${escapeHtml(letter)}</a></li>`,
    )
    .join('');
  const sections = letters.map((letter) => {
    const rows = (groups.get(letter) ?? []).map((entry) => {
      const kind = site.i18n.text(`kind.${entry.symbol.kind}`);
      const place =
        entry.symbol === entry.top
          ? site.i18n.t(
              'index.in',
              { kind },
              { place: `<code>${escapeHtml(entry.symbol.page.module)}</code>` },
            )
          : site.i18n.t('index.of', { kind }, { owner: `<code>${escapeHtml(entry.owner)}</code>` });
      const summary = shortSummaryHtml(
        docOf(site, entry.symbol),
        renderContext(site, path, docFileOf(site, entry.symbol)),
      );
      const rank = since.rankOf(entry.symbol);
      return `<dt${rank === 0 ? '' : ` data-since="${rank}"`}>${entryLink(path, entry)} <span class="tdc-muted">${place}</span></dt><dd>${summary}</dd>`;
    });
    const id = `letter-${letter === '#' ? 'other' : letter}`;
    return `<section id="${id}"><h2 class="tdc-section-title">${letter === '#' ? site.i18n.t('index.other') : escapeHtml(letter)}</h2><dl class="tdc-entries">${rows.join('')}</dl></section>`;
  });
  return layout(site, {
    path,
    title: site.i18n.text('index.title'),
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      { label: site.i18n.text('index.title') },
    ],
    main: `<article class="tdc-index-page">${titleHtml(['index'], site.i18n.t('index.title'), '', false)}
<nav class="tdc-letters" aria-label="${site.i18n.t('index.letters')}"><ul>${nav}</ul></nav>
${sinceHtml(site, since.versions)}${sections.join('\n')}
</article>`,
    toc: letters.map((letter) => ({
      id: `letter-${letter === '#' ? 'other' : letter}`,
      label: letter === '#' ? site.i18n.text('index.other') : letter,
    })),
  });
}

/**
 * @summary Writes the "Use" page of a type: the symbols that use it, by the kind of use.
 *
 * @description
 * The sections are the kinds of use: types that extend or implement it, parameters, return
 * values, properties and variables, and type aliases. Each entry links to the symbol or the
 * member that uses the type, with its summary.
 *
 * @example
 * Example 1: Write the "Use" pages of a site
 * ```ts
 * for (const [ref] of site.relations.uses) files.set(site.plan.usePathOf(ref)!, usePage(site, ref));
 * ```
 *
 * @example
 * Example 2: The path of a "Use" page
 * ```ts
 * site.plan.usePathOf('@fx/lib:Comparator'); // '1.0.0/en/api/@fx/lib/~use/Comparator.html'
 * ```
 *
 * @param {ISiteContext} site The site.
 * @param {TSymbolRef} ref The type.
 * @returns {string | undefined} The HTML document, or `undefined` when the type has no page or no uses.
 *
 * @public
 */
export function usePage(site: ISiteContext, ref: TSymbolRef): string | undefined {
  const symbol = site.model.symbols[ref];
  const page = site.plan.symbols.get(ref);
  const path = site.plan.usePathOf(ref);
  const uses = site.relations.uses.get(ref) ?? [];
  if (symbol === undefined || page === undefined || path === undefined || uses.length === 0) {
    return undefined;
  }
  const modulePage = site.plan.modules.get(page.module);
  const project = modulePage?.project;
  const toc: ITocEntry[] = [];
  const sections = USE_SECTIONS.flatMap(([kind, title]) => {
    const rows = uses
      .filter((use) => use.kind === kind)
      .flatMap((use) => {
        const user = site.model.symbols[use.by];
        const target = site.plan.pathOf({ ref: use.by });
        if (user === undefined || target === undefined) {
          return [];
        }
        const parents = site.plan.symbols.has(use.by) ? [] : parentsOf(site, user);
        const [top = user] = parents;
        const entry: IShownSymbol = {
          symbol: user,
          top,
          owner: parents.map((each) => (each === top ? each.page.name : each.name)).join('.'),
          path: target,
          project: user.project,
        };
        const summary = shortSummaryHtml(
          docOf(site, user),
          renderContext(site, path, docFileOf(site, user)),
        );
        return [`<dt>${entryLink(path, entry)}</dt><dd>${summary}</dd>`];
      });
    if (rows.length === 0) {
      return [];
    }
    toc.push({ id: `use-${kind}`, label: site.i18n.text(title) });
    return [
      `<section id="use-${kind}"><h2 class="tdc-section-title">${site.i18n.t(title)}</h2><dl class="tdc-entries">${rows.join('')}</dl></section>`,
    ];
  });
  const back = `<a href="${escapeUrl(relativeUrl(path, page.path))}"><code>${escapeHtml(symbol.page.name)}</code></a>`;
  return layout(site, {
    path,
    title: site.i18n.text('use.title', { name: symbol.page.name }),
    ...(project === undefined ? {} : { project }),
    module: page.module,
    symbol: ref,
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      ...(project === undefined
        ? []
        : [{ label: project.info.name, path: site.plan.projectPath(project) }]),
      { label: symbol.page.name, path: page.path },
      { label: site.i18n.text('use.crumb') },
    ],
    main: `<article class="tdc-use-page">
<p class="tdc-kind">${site.i18n.t(`kind.${symbol.kind}`)}</p>
${titleHtml(['uses'], site.i18n.t('use.title', { name: symbol.page.name }), '', false)}
<p>${site.i18n.t('use.intro', {}, { name: back })}</p>
${sections.join('\n')}
</article>`,
    toc,
  });
}

/**
 * @summary Returns the symbols above a member, the top-level symbol first.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} symbol The member.
 * @returns {IDocSymbol[]} The parents. Empty for a top-level symbol.
 */
function parentsOf(site: ISiteContext, symbol: IDocSymbol): IDocSymbol[] {
  const parents: IDocSymbol[] = [];
  let parent = symbol.parent === undefined ? undefined : site.model.symbols[symbol.parent];
  while (parent !== undefined) {
    parents.unshift(parent);
    parent = parent.parent === undefined ? undefined : site.model.symbols[parent.parent];
  }
  return parents;
}
