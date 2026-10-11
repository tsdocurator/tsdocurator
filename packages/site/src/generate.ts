/**
 * @fileoverview
 * @summary Makes every file of the static site from the linked model, in memory.
 * @description
 * {@linkcode generateSite} plans the pages, writes each page with the templates, adds the
 * sidebar data of each project, the design system of `@altjsdoc/theme` and the base
 * script, and returns all files in a map. It does not write to disk, so tests and other
 * tools can read the result. `writeSite` writes the map to a folder.
 *
 * ```text
 *   <out>/index.html                              redirect to the current version
 *   <out>/assets/css/site.css                     the theme: tokens, icons, components
 *   <out>/assets/js/theme.js, assets/js/base.js   theme before paint, base layer
 *   <out>/assets/icons/<name>.svg, map.json       the icons (P-029)
 *   <out>/<version>/data/nav/<project>.js         the module tree of the sidebar
 *   <out>/<version>/<locale>/index.html           overview
 *   <out>/<version>/<locale>/guide/local-server.html
 *   <out>/<version>/<locale>/api/<module>/...     module and symbol pages
 * ```
 *
 * @example
 * Make the site and count its files
 * ```ts
 * const site = generateSite(model, { version: '1.0.0' });
 * site.files.size;
 * ```
 * @author MathAid
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import type {
  IDocModel,
  ILinkedReference,
  ILinkTarget,
  IProjectModel,
  IViewNode,
} from '@altjsdoc/core/model';

import { buildTheme, type IThemeOptions } from '@altjsdoc/theme';

import { escapeHtml, escapeUrl } from './html.ts';
import {
  guidePage,
  modulePage,
  navFileOf,
  overviewPage,
  symbolPage,
  type ISiteContext,
} from './pages.ts';
import { deprecatedPage, indexPage, treePage, usePage } from './javadoc-pages.ts';
import type { INewsItem } from './news.ts';
import { isPrivate, planSite, type ISitePlan } from './plan.ts';
import { findRelations } from './relations.ts';
import { summaryText } from './render-doc.ts';
import { searchIndexScript } from './search.ts';
import { vendorFiles } from './vendor.ts';

/**
 * @summary The options of {@linkcode generateSite}.
 * @public
 */
export interface IGenerateOptions {
  /** The version folder, for example `1.0.0`. Default: `current`. */
  readonly version?: string;
  /** The locale folder and the `lang` of the pages. Default: `en`. */
  readonly locale?: string;
  /** The title of the site. Default: `Documentation`. */
  readonly title?: string;
  /** The text of the footer. Default: `Made with altjsdoc.` */
  readonly footer?: string;
  /** The design-system options: tokens, fonts, icons and extra CSS. Default: the theme of the deck. */
  readonly theme?: IThemeOptions;
  /** The links of the header, such as a store or a blog. Default: none. */
  readonly headerLinks?: readonly IHeaderLink[];
  /** The social links of the floating pill. Default: none. */
  readonly social?: ISocialLinks;
  /** The news feed: its address, for the enhanced layer, and the entries that the build loaded with `loadNews`. Default: no news. */
  readonly news?: INewsOptions;
}

/**
 * @summary One link of the header.
 * @public
 */
export interface IHeaderLink {
  /** The text of the link. */
  readonly label: string;
  /** The address. A web address opens another site and shows the external-link icon. */
  readonly href: string;
  /** The hover description of the link. */
  readonly description?: string;
  /** The icon name of the icon map. Default: `external-link` for a web address, else none. */
  readonly icon?: string;
}

/**
 * @summary The social links of the floating pill, by kind.
 * @public
 */
export interface ISocialLinks {
  /** The source repository. */
  readonly repository?: string;
  /** The community chat. */
  readonly chat?: string;
  /** The video channel. */
  readonly video?: string;
  /** The news or release feed. */
  readonly feed?: string;
}

/**
 * @summary The news of the site.
 * @public
 */
export interface INewsOptions {
  /** The address of the feed, which the enhanced layer loads again at run time. */
  readonly url?: string;
  /** The entries that the build loaded, newest first. */
  readonly items: readonly INewsItem[];
  /** The number of entries to show. Default: `3`. */
  readonly count?: number;
}

/**
 * @summary The result of {@linkcode generateSite}.
 * @public
 */
export interface IGeneratedSite {
  /** The plan of the pages. */
  readonly plan: ISitePlan;
  /** The content of every file, by its path in the output folder, with `/` separators. */
  readonly files: ReadonlyMap<string, string>;
  /** The warnings for the user, for example the notice of the default icons (R-25). */
  readonly warnings: readonly string[];
}

/**
 * @summary One node of the sidebar data of a project.
 */
interface INavNode {
  /** The text of the node. */
  readonly label: string;
  /** The path of the page of the node, relative to the output folder. */
  readonly path?: string;
  /** The child nodes. */
  readonly children?: readonly INavNode[];
}

/**
 * @summary The folder of the static assets of the package.
 * @type {string}
 */
const ASSETS = fileURLToPath(new URL('../assets/', import.meta.url));

/**
 * @summary Reads every file under a folder, with paths relative to a base folder.
 * @param {string} folder The folder.
 * @param {string} base The base folder of the paths.
 * @returns {Array<[string, string]>} The paths, with `/` separators, and the contents.
 */
function readTree(folder: string, base: string): Array<[string, string]> {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry): Array<[string, string]> => {
    const path = join(folder, entry.name);
    return entry.isDirectory()
      ? readTree(path, base)
      : [[relative(base, path).split('\\').join('/'), readFileSync(path, 'utf8')]];
  });
}

/**
 * @summary Makes the sidebar data of a project from its Imports view.
 * @param {ISitePlan} plan The plan.
 * @param {IProjectModel} project The project.
 * @param {readonly IViewNode[]} nodes The nodes of the view.
 * @returns {INavNode[]} The sidebar nodes.
 */
function navNodes(
  plan: ISitePlan,
  project: IProjectModel,
  nodes: readonly IViewNode[],
): INavNode[] {
  return nodes.map((node) => {
    const record = project.tree?.modules[node.module];
    const page = plan.modules.get(node.module);
    const symbols = (page?.symbols ?? []).flatMap((symbol): INavNode[] => {
      const path = plan.symbols.get(symbol.id)?.path;
      return path === undefined ? [] : [{ label: symbol.page.name, path }];
    });
    const children = [...navNodes(plan, project, node.children), ...symbols];
    return {
      label: node.namespace ?? record?.importPath ?? record?.name ?? node.module,
      ...(page === undefined ? {} : { path: page.path }),
      ...(children.length === 0 ? {} : { children }),
    };
  });
}

/**
 * @summary Makes the classic script that registers the sidebar data of a project.
 * @description
 * The script works from `file://` too, because it does not use `fetch`. It adds the data
 * to `window.__AJD__.nav`, and the base script reads it there.
 * @param {string} name The name of the project.
 * @param {readonly INavNode[]} nodes The sidebar nodes.
 * @returns {string} The script.
 */
function navScript(name: string, nodes: readonly INavNode[]): string {
  // `<` is escaped, so a label cannot close a script element when a page inlines the data.
  const json = JSON.stringify(nodes).replace(/</g, '\\u003c');
  return `(window.__AJD__ = window.__AJD__ || {}).nav = window.__AJD__.nav || {};\nwindow.__AJD__.nav[${JSON.stringify(name)}] = ${json};\n`;
}

/**
 * @summary Makes the classic script with the hover-card data of every symbol and member that has a page.
 *
 * @description
 * The script adds `window.__AJD__.cards`: by output path (with the anchor of a member),
 * the kind, the name, the place and the plain-text summary. The base script loads it the
 * first time the reader points at a link, so pages that need no card do not load it. It is
 * a classic script, so it works from `file://` too.
 *
 * @param {IDocModel} model The linked model.
 * @param {ISitePlan} plan The plan.
 * @returns {string} The script.
 */
function cardsScript(model: IDocModel, plan: ISitePlan): string {
  const cards: Record<
    string,
    readonly [kind: string, name: string, place: string, summary: string]
  > = {};
  for (const symbol of Object.values(model.symbols)) {
    const path = plan.pathOf({ ref: symbol.id });
    if (path === undefined || isPrivate(symbol)) {
      continue;
    }
    const parent = symbol.parent === undefined ? undefined : model.symbols[symbol.parent];
    const generic =
      symbol.typeParameters === undefined || symbol.typeParameters.length === 0
        ? ''
        : `<${symbol.typeParameters.map((parameter) => parameter.name).join(', ')}>`;
    const name =
      parent === undefined ? `${symbol.page.name}${generic}` : `${parent.name}.${symbol.name}`;
    cards[path] = [symbol.kind, name, symbol.page.module, summaryText(symbol.doc)];
  }
  // `<` is escaped, so a summary cannot close a script element when a page inlines the data.
  const json = JSON.stringify(cards).replace(/</g, '\\u003c');
  return `(window.__AJD__ = window.__AJD__ || {}).cards = ${json};\n`;
}

/**
 * @summary Makes the root page, which sends the browser to the overview of the current version.
 * @param {ISitePlan} plan The plan.
 * @param {string} title The title of the site.
 * @returns {string} The HTML document.
 */
function redirectPage(plan: ISitePlan, title: string): string {
  const url = escapeUrl(plan.overview);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="refresh" content="0; url=${url}">
<title>${escapeHtml(title)}</title>
</head>
<body>
<p><a href="${url}">Open the documentation</a>.</p>
</body>
</html>
`;
}

/**
 * @summary Makes every file of the static site from the linked model.
 *
 * @description
 * The function plans the pages with `planSite`, then writes the overview, the guide, one
 * page for each planned module and symbol, the sidebar data of each documented project,
 * the root redirect and the static assets. Links in comments use the resolved references
 * of the model, so the function does not resolve anything again.
 *
 * The CLI `build` command calls this function and then `writeSite`. Other tools can call
 * it to check pages in memory, or to add their own files to the map before they write it.
 *
 * @example
 * Example 1: Make the site of a model
 * ```ts
 * const { files } = generateSite(model, { version: '1.0.0', title: 'Fixtures' });
 * files.get('1.0.0/en/index.html');
 * ```
 *
 * @example
 * Example 2: Make the site and write it
 * ```ts
 * writeSite(generateSite(model).files, 'docs-out');
 * ```
 *
 * @param {IDocModel} model The linked model.
 * @param {IGenerateOptions} [options] The version, the locale, the title, the footer and the theme.
 * @returns {IGeneratedSite} The plan and the files.
 *
 * @public
 */
export function generateSite(model: IDocModel, options: IGenerateOptions = {}): IGeneratedSite {
  const version = options.version ?? 'current';
  const locale = options.locale ?? 'en';
  const documented = model.projects.filter((project) => project.status === 'documented');
  const title = options.title ?? 'Documentation';
  const plan = planSite(model, { version, locale });

  // One index of every resolved reference, by file and source offset of the tag.
  const links = new Map<string, ILinkTarget>();
  const addLinks = (references: readonly ILinkedReference[]): void => {
    for (const reference of references) {
      if (reference.target !== undefined) {
        links.set(`${reference.file}\0${reference.at}`, reference.target);
      }
    }
  };
  for (const symbol of Object.values(model.symbols)) {
    addLinks(symbol.links);
  }
  for (const project of model.projects) {
    for (const references of Object.values(project.moduleLinks ?? {})) {
      addLinks(references);
    }
  }

  const theme = buildTheme(options.theme);
  const site: ISiteContext = {
    model,
    plan,
    title,
    locale,
    linkAt: (file, at) => links.get(`${file}\0${at}`),
    ...(theme.fontsHref === undefined ? {} : { fontsHref: theme.fontsHref }),
    iconNotice: theme.iconNotice,
    footer: options.footer ?? 'Made with altjsdoc.',
    relations: findRelations(model, plan),
    accents: theme.accents,
    headerLinks: options.headerLinks ?? [],
    social: options.social ?? {},
    ...(options.news === undefined ? {} : { news: options.news }),
  };
  const files = new Map<string, string>();
  for (const [path, content] of theme.files) {
    files.set(path, content);
  }
  for (const [path, content] of vendorFiles()) {
    files.set(path, content);
  }
  // The type declarations of the shared scripts are for the build, not for the site.
  for (const [path, content] of readTree(ASSETS, ASSETS).filter(
    ([each]) => !each.endsWith('.d.ts'),
  )) {
    files.set(`assets/${path}`, content);
  }
  files.set('index.html', redirectPage(plan, title));
  files.set(plan.overview, overviewPage(site));
  files.set(plan.guide, guidePage(site));
  for (const [id, page] of plan.modules) {
    files.set(page.path, modulePage(site, id, page));
  }
  for (const page of plan.symbols.values()) {
    files.set(page.path, symbolPage(site, page));
  }
  files.set(plan.tree, treePage(site));
  files.set(plan.deprecated, deprecatedPage(site));
  files.set(plan.index, indexPage(site));
  for (const ref of site.relations.uses.keys()) {
    const path = plan.usePathOf(ref);
    const html = usePage(site, ref);
    if (path !== undefined && html !== undefined) {
      files.set(path, html);
    }
  }
  files.set(`${version}/data/cards.js`, cardsScript(model, plan));
  files.set(`${version}/data/search/${locale}.js`, searchIndexScript(site));
  for (const project of documented) {
    files.set(
      `${version}/data/nav/${navFileOf(project)}`,
      navScript(project.info.name, navNodes(plan, project, project.tree?.imports ?? [])),
    );
  }
  return { plan, files, warnings: theme.warnings };
}
