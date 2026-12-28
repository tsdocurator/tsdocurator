/**
 * @fileoverview
 * @summary The page templates: the shared layout, and the overview, module, symbol and guide pages.
 * @description
 * Each template returns one complete HTML document with the anatomy of the design deck
 * (`docs/DESIGN.md` section 3). The documents are readable with no JavaScript (section 9.2
 * of `docs/ARCHITECTURE.md`). Every text from the model is escaped.
 *
 * ```text
 *   <header>  menu (phone), logo and site name
 *   <nav>     package bar: the packages, then the entry points of the current package
 *   <nav>     sidebar: the overview and the symbols of the module by kind, then the
 *             module tree (base script). Tablet: an icon rail. Phone: a drawer (:target).
 *   <main>    breadcrumbs, then the page
 *   <aside>   "On this page"
 *   <footer>
 * ```
 *
 * Icons are `<span class="tdc-icon tdc-i-<name>">` elements. The names are the names of
 * the icon map of `@tsdocurator/theme`. The class names start with `tdc-`, so a theme can
 * style them without clashes.
 *
 * @example
 * Write the page of a symbol
 * ```ts
 * const html = symbolPage(site, page);
 * ```
 * @author MathAid
 */

import type { IBlockTagNode, IDocComment } from '@tsdocurator/core/doctree';
import type {
  IDocModel,
  IDocSymbol,
  ILinkTarget,
  IProjectModel,
  IViewNode,
  TModuleId,
  TSymbolRef,
} from '@tsdocurator/core/model';

import { resolveLocalLink } from '@tsdocurator/resources';

import { brandHtml, brandIcons, type IBrandPlace, type IBrandRecord } from './brand.ts';
import { examplesSection } from './examples.ts';
import type { IPlaygroundPlan } from './playground.ts';
import { escapeHtml, escapeUrl } from './html.ts';
import { moduleLabel, moduleTitle, moduleTrail, moduleTree } from './module-tree.ts';
import { isPrivate, type IModulePage, type ISitePlan, type ISymbolPage } from './plan.ts';
import type { IHeritageLink, IRelations } from './relations.ts';
import type { IHeaderLink, INewsOptions, ISocialLinks } from './generate.ts';
import type { IAccent } from '@tsdocurator/theme';
import type { ITranslator } from './i18n.ts';
import { languageName } from './languages.ts';
import type { IPageRegion, IPageWriter } from './page-writer.ts';
import { langAttributes } from './resource-i18n.ts';
import {
  blocksOf,
  descriptionHtml,
  inlineHtml,
  otherBlocks,
  shortSummaryHtml,
  summaryHtml,
  type IRenderContext,
} from './render-doc.ts';
import { signaturesHtml } from './signature.ts';
import { anchorFor, relativeUrl } from './urls.ts';
import { versionsPath } from './version-pages.ts';

/**
 * @summary Everything that the templates share: the model, the plan and the site options.
 * @public
 */
export interface ISiteContext {
  /** The linked model. */
  readonly model: IDocModel;
  /** The plan of the pages. */
  readonly plan: ISitePlan;
  /** The version of the documented code. Its folder is `plan.version`, which is the channel when there is one. */
  readonly version: string;
  /** The hash of the scripts, the styles and the data, for their addresses (R-18). */
  readonly build: string;
  /** The title of the site. */
  readonly title: string;
  /** The language of the pages, for the `lang` attribute. */
  readonly locale: string;
  /** The translations of the locale of the pages. */
  readonly i18n: ITranslator;
  /** Every locale of the site, the source first, for the language picker and `hreflang`. */
  readonly locales: readonly string[];
  /** Runs the search in a worker: only for a large index (`SEARCH_WORKER_SIZE`). */
  readonly searchWorker?: boolean;
  /** Returns the target of the reference whose tag starts at a source offset of a file. */
  readonly linkAt: (file: string, at: number) => ILinkTarget | undefined;
  /** The URL of the font style sheet, when the theme has one. */
  readonly fontsHref?: string;
  /** `true` when pages show the notice of the default icons (R-25). */
  readonly iconNotice: boolean;
  /** The text of the footer. */
  readonly footer: string;
  /** The hierarchy and the uses of the symbols. */
  readonly relations: IRelations;
  /** The runtime set of accents of the Appearance panel. */
  readonly accents: Readonly<Record<string, IAccent>>;
  /** The links of the header from the config. */
  readonly headerLinks: readonly IHeaderLink[];
  /** The social links of the floating pill. */
  readonly social: ISocialLinks;
  /** The news, when the site has a feed. */
  readonly news?: INewsOptions;
  /** The playground, when the config has a runner server. */
  readonly playground?: IPlaygroundPlan;
  /** The options of the landing page. */
  readonly landing?: ILandingOptions;
  /** The sign-in, for a site with protected pages (M10.3). */
  readonly signIn?: ISignInPlan;
  /** The logo and the favicon, when the config has them. */
  readonly brand?: IBrandRecord;
  /** Returns the web address of a line of a source file, for a site that links to its repository. */
  readonly sourceUrl?: (file: string, line: number) => string;
  /** Writes the pages: as documents, or as the records of a framework project. */
  readonly writer: IPageWriter;
}

/**
 * @summary The name of the page for an address that the site does not have, in the folder of each locale.
 * @type {string}
 * @internal
 */
export const NOT_FOUND = '404.html';

/**
 * @summary The options of the landing page: the overview of the site (M10.3).
 * @public
 */
export interface ILandingOptions {
  /** `page`: the sidebar, the page and the rail. `wide`: the page takes the whole width. Default: `wide` for an HTML landing page, else `page`. */
  readonly layout?: 'page' | 'wide';
  /** Shows the table of the packages under the landing page. Default: `true`. */
  readonly packages?: boolean;
  /** Shows the README of the root when the site has no landing page. Default: `true`. */
  readonly readme?: boolean;
}

/**
 * @summary What the pages say about the sign-in of the site.
 * @internal
 */
export interface ISignInPlan {
  /** The output path of the script with the options of the sign-in. */
  readonly data: string;
}

/**
 * @summary One step of the breadcrumbs.
 * @internal
 */
export interface ICrumb {
  /** The text of the step. */
  readonly label: string;
  /** The output path of the step, when it is a link. */
  readonly path?: string;
}

/**
 * @summary One entry of "On this page".
 * @internal
 */
export interface ITocEntry {
  /** The id of the section. */
  readonly id: string;
  /** The text of the entry. */
  readonly label: string;
  /** The entries under this one, such as the methods under "Methods". They show in code font. */
  readonly children?: readonly ITocEntry[];
  /** Shows the children in the text font, for the headings of a document. */
  readonly plain?: boolean;
  /** The language of the text, when it is not the language of the page. */
  readonly lang?: string;
}

/**
 * @summary The parts of one page that the layout puts together.
 * @internal
 */
export interface IShell {
  /** The output path of the page. */
  readonly path: string;
  /** The title of the page, before the site title. */
  readonly title: string;
  /** The project of the page, for the package bar and the module tree. */
  readonly project?: IProjectModel;
  /** The module of the page, for the module tab and the symbols of the sidebar. */
  readonly module?: TModuleId;
  /** The symbol of the page, to mark it in the sidebar. */
  readonly symbol?: TSymbolRef;
  /** The breadcrumbs, from the overview to the page. */
  readonly crumbs: readonly ICrumb[];
  /** The HTML of the main part. */
  readonly main: string;
  /** The entries of "On this page". */
  readonly toc: readonly ITocEntry[];
  /** `true` to show the news at the end of the page, as on the symbol page of the deck. */
  readonly news?: boolean;
  /** `true` for a resource page or the list of resources, to mark the link in the header. */
  readonly resource?: boolean;
  /** The HTML of the sidebar, in place of the symbols of the module. */
  readonly sidebar?: string;
  /** `true` for a page that takes the whole width: no sidebar, and the rail is under the page. */
  readonly wide?: boolean;
  /** `true` for the public page in place of a protected page: it asks the reader to sign in. */
  readonly isLocked?: boolean;
}

/**
 * @summary The member groups of a symbol page, in order: id, message key of the label, icon and kinds.
 * @type {ReadonlyArray<[string, string, string, readonly string[]]>}
 */
const MEMBER_GROUPS: ReadonlyArray<
  readonly [id: string, label: string, icon: string, kinds: readonly string[]]
> = [
  ['constructors', 'group.constructors', 'constructor', ['constructor']],
  ['properties', 'group.properties', 'field', ['field']],
  ['accessors', 'group.accessors', 'accessor', ['accessor']],
  ['methods', 'group.methods', 'method', ['method', 'generator']],
  ['enum-members', 'group.members', 'enum-member', ['enum-member']],
  [
    'namespace-members',
    'group.members',
    'namespace',
    [
      'function',
      'class',
      'interface',
      'type-alias',
      'union',
      'object',
      'enum',
      'variable',
      'array',
      'namespace',
      'decorator',
    ],
  ],
];

/**
 * @summary The export groups of a module page and of the sidebar, in order: id, message key of the label, icon and kinds.
 * @type {ReadonlyArray<[string, string, string, readonly string[]]>}
 */
const EXPORT_GROUPS: ReadonlyArray<
  readonly [id: string, label: string, icon: string, kinds: readonly string[]]
> = [
  ['classes', 'group.classes', 'class', ['class']],
  ['interfaces', 'group.interfaces', 'interface', ['interface']],
  ['functions', 'group.functions', 'function', ['function', 'generator', 'decorator']],
  ['type-aliases', 'group.typeAliases', 'type-alias', ['type-alias', 'union', 'object']],
  ['enums', 'group.enums', 'enum', ['enum']],
  ['namespaces', 'group.namespaces', 'namespace', ['namespace']],
  ['variables', 'group.variables', 'variable', ['variable', 'array']],
];

/**
 * @summary The icons of the badges that are not modifiers.
 * @type {Readonly<Record<string, string>>}
 */
const BADGE_ICONS: Readonly<Record<string, string>> = {
  /** A deprecated symbol. */
  deprecated: 'warning',
  /** A beta symbol. */
  beta: 'info',
  /** An alpha symbol. */
  alpha: 'info',
  /** An experimental symbol. */
  experimental: 'info',
  /** An internal symbol. */
  internal: 'lock',
  /** The version that added the symbol. */
  since: 'since',
};

/**
 * @summary Writes an icon of the icon map.
 * @param {string} name The icon name, for example `class` or `search`.
 * @param {boolean} [small] `true` for the small size of lists and badges. Default: `false`.
 * @returns {string} The HTML of the icon. It is hidden from screen readers, so the text next to it must say the same.
 * @internal
 */
export function icon(name: string, small = false): string {
  return `<span class="tdc-icon${small ? ' tdc-icon-small' : ''} tdc-i-${escapeHtml(name)}" aria-hidden="true"></span>`;
}

/**
 * @summary Makes the link context of a page, for a comment of a file.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {string} file The file of the comment, relative to the workspace root.
 * @returns {IRenderContext} The context.
 * @internal
 */
export function renderContext(site: ISiteContext, path: string, file: string): IRenderContext {
  return {
    file,
    linkAt: site.linkAt,
    href: (target) => hrefOf(site, path, target),
    address: (href) => localHrefOf(site, path, file, href),
    locale: site.locale,
    untranslated: site.i18n.untranslated,
    sourceLocale: site.i18n.source,
    untranslatedNote: site.i18n.text('doc.untranslated'),
  };
}

/**
 * @summary Returns the translated doc comment of a symbol, or of one overload of it.
 * @description
 * An inherited comment uses the keys of the symbol it comes from, so one translation
 * serves every symbol that inherits it.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} symbol The symbol.
 * @param {number} [overload] The position of the overload, for the comment of one signature.
 * @returns {IDocComment | undefined} The comment, translated where the catalog has it.
 * @internal
 */
export function docOf(
  site: ISiteContext,
  symbol: IDocSymbol,
  overload?: number,
): IDocComment | undefined {
  const base = `sym:${symbol.inheritedFrom ?? symbol.id}`;
  if (overload === undefined) {
    return site.i18n.doc(symbol.doc, base);
  }
  return site.i18n.doc(symbol.signatures?.[overload]?.doc, `${base}(${overload})`);
}

/**
 * @summary Returns the relative URL of a target from a page.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {ILinkTarget} target The target.
 * @returns {string | undefined} The URL, or `undefined` when the target has no page.
 * @internal
 */
export function hrefOf(site: ISiteContext, path: string, target: ILinkTarget): string | undefined {
  if (target.url !== undefined) {
    return target.url;
  }
  const to = site.plan.pathOf(target);
  return to === undefined ? undefined : relativeUrl(path, to);
}

/**
 * @summary Returns the URL of a Markdown address: the page of a resource, of the examples or of a module, or the copy of an asset.
 * @description
 * The function serves resources, doc comments and examples, so a link works the same way in
 * each of them. An address on the web, and an anchor of the same page, stay as written. A
 * link to a whole-file translation goes to the page of its locale, and a link from a
 * translation to its own source goes to the source locale, so `[English](GUIDE.md)` works.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {string} from The file that has the link, relative to the workspace root.
 * @param {string} href The address as written.
 * @returns {string | null | undefined} The URL, `undefined` to keep the address, or `null` when the site does not have the target.
 * @internal
 */
export function localHrefOf(
  site: ISiteContext,
  path: string,
  from: string,
  href: string,
): string | null | undefined {
  const target = resolveLocalLink(from, href);
  if (target === undefined) {
    return undefined;
  }
  const { plan } = site;
  const url = (to: string): string => relativeUrl(path, to);
  const hash = href.includes('#') ? `#${href.slice(href.indexOf('#') + 1)}` : '';
  const translation = plan.translations.get(target);
  const resource = plan.resources.get(translation?.source ?? target);
  if (resource !== undefined) {
    const locale =
      translation?.locale ??
      (plan.translations.get(from)?.source === target ? site.i18n.source : site.locale);
    if (locale !== site.locale && site.locales.includes(locale)) {
      return `${url(localePath(site, resource.path, locale))}${hash}`;
    }
    if (resource.path === path) {
      return hash === '' ? url(path) : hash;
    }
    return `${url(resource.path)}${hash}`;
  }
  if (plan.landing.has(target)) {
    return `${url(plan.overview)}${hash}`;
  }
  const examples = plan.examplesPath(target);
  if (examples !== undefined) {
    return url(examples);
  }
  if (plan.assets.has(target)) {
    return url(plan.assetPath(target));
  }
  const module = plan.fileModule(target);
  const page = module === undefined ? undefined : plan.modules.get(module);
  // A missing file, a secret, a folder or a file with no page: the site does not have it.
  return page === undefined ? null : url(page.path);
}

/**
 * @summary Returns the file that the doc comment of a symbol comes from: the file of the source of an inherited comment.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {string} The file, relative to the workspace root.
 * @internal
 */
export function docFileOf(site: ISiteContext, symbol: IDocSymbol): string {
  const source =
    symbol.inheritedFrom === undefined ? undefined : site.model.symbols[symbol.inheritedFrom];
  return (source ?? symbol).source.file;
}

/**
 * @summary The order of names in the sidebar: alphabetical, with no difference of case.
 * @description
 * Each page sorts its sidebar. One shared collator is many times faster than
 * `localeCompare` with options, which makes a collator for each call.
 * @type {Intl.Collator}
 */
const NAME_ORDER: Intl.Collator = new Intl.Collator('en', { sensitivity: 'base' });

/**
 * @summary Writes the sidebar: the overview and the symbols of a module by kind, or the packages.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @returns {string} The HTML of the sidebar content.
 */
function sidebarHtml(site: ISiteContext, shell: IShell): string {
  const url = (to: string): string => escapeUrl(relativeUrl(shell.path, to));
  const page = shell.module === undefined ? undefined : site.plan.modules.get(shell.module);
  let html = '';
  if (page === undefined) {
    const items = site.model.projects
      .filter((project) => project.status === 'documented')
      .map(
        (project) =>
          `<li><a href="${url(site.plan.projectPath(project))}">${icon('package', true)}<span>${escapeHtml(project.info.name)}</span></a></li>`,
      )
      .join('');
    html += `<section class="tdc-side-group"><h2>${icon('packages')}<span>${site.i18n.t('nav.packages')}</span></h2><ul class="tdc-side-list">${items}</ul></section>`;
  } else {
    const here = page.path === shell.path ? ' aria-current="page"' : '';
    html += `<a class="tdc-side-overview" href="${url(page.path)}"${here}>${icon('overview')}<span>${site.i18n.t('nav.overview')}</span></a>`;
    for (const [, label, groupIcon, kinds] of EXPORT_GROUPS) {
      const group = page.exports
        .filter(({ symbol }) => kinds.includes(symbol.kind))
        .sort((a, b) => NAME_ORDER.compare(a.name, b.name));
      if (group.length === 0) {
        continue;
      }
      const items = group
        .map(({ name, symbol }) => {
          const target = site.plan.symbols.get(symbol.id);
          const current = symbol.id === shell.symbol ? ' aria-current="page"' : '';
          const inner = `${icon(symbol.kind, true)}<span>${escapeHtml(name)}</span>`;
          return `<li>${target === undefined ? inner : `<a href="${url(target.path)}"${current}>${inner}</a>`}</li>`;
        })
        .join('');
      html += `<section class="tdc-side-group"><h2>${icon(groupIcon)}<span>${site.i18n.t(label)}</span></h2><ul class="tdc-side-list">${items}</ul></section>`;
    }
  }
  if (shell.project !== undefined) {
    html += `<div class="tdc-side-tree" id="tdc-tree" data-project="${escapeHtml(shell.project.info.name)}" hidden></div>`;
  }
  return html;
}

/**
 * @summary Writes the module tree of a project for the module dropdown: the entry points, and the barrels and namespaces under each, as nested lists. The tree of an application has its folders.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @param {IProjectModel} project The project.
 * @param {readonly IViewNode[]} nodes The nodes.
 * @param {IViewNode} [above] The node above them. Not there for the nodes at the top.
 * @returns {string} The HTML of the list items.
 */
function moduleTreeHtml(
  site: ISiteContext,
  shell: IShell,
  project: IProjectModel,
  nodes: readonly IViewNode[],
  above?: IViewNode,
): string {
  return nodes
    .map((node) => {
      const page = site.plan.modules.get(node.module);
      const label = moduleLabel(project, node, above);
      const current = node.module === shell.module ? ' aria-current="page"' : '';
      const text = `${moduleIcon(project, node)}<span>${escapeHtml(label)}</span>`;
      const link =
        page === undefined
          ? `<span class="tdc-tree-label">${text}</span>`
          : `<a href="${escapeUrl(relativeUrl(shell.path, page.path))}"${current} title="${escapeHtml(node.module)}">${text}</a>`;
      if (node.children.length === 0) {
        return `<li>${link}</li>`;
      }
      // A branch opens when it holds the current module, so the reader sees where the page is.
      // The toggle is its own control beside the link: a link in a summary is a nested control.
      const open = moduleTrail([node], shell.module).length > 0 ? ' open' : '';
      return `<li class="tdc-branch">${link}<details${open}><summary><span class="tdc-visually-hidden">${site.i18n.t('nav.showUnder', { name: label })}</span></summary><ul>${moduleTreeHtml(site, shell, project, node.children, node)}</ul></details></li>`;
    })
    .join('');
}

/**
 * @summary Writes the icon of a module in a list: a namespace, a folder, or a module of its language.
 * @param {IProjectModel} project The project.
 * @param {IViewNode} node The node of the module.
 * @returns {string} The HTML.
 */
function moduleIcon(project: IProjectModel, node: IViewNode): string {
  const record = project.tree?.modules[node.module];
  return icon(
    node.namespace !== undefined
      ? 'namespace'
      : record?.kind === 'directory'
        ? 'modules'
        : /\.[cm]?jsx?$/.test(record?.file ?? '')
          ? 'module-js'
          : 'module-ts',
    true,
  );
}

/**
 * @summary Writes one section of the package bar: the tabs that fit, and a dropdown with every item.
 *
 * @description
 * The tabs never scroll and never push the other section away: each section takes at most
 * half of the bar. The base script hides the tabs that do not fit and shows their number
 * on the dropdown. The dropdown always lists every item, so with no script every item is
 * still one click away. On a phone, only the dropdown shows, with the current item as its
 * label.
 *
 * @param {string} kind `packages` or `modules`: the class and the icon of the section.
 * @param {string} label The HTML of the text of the section, for example `Packages`.
 * @param {string} all The HTML of the name of the dropdown, for screen readers, for example `All packages`.
 * @param {string} tabs The HTML of the tab items.
 * @param {string} menu The HTML of the dropdown items.
 * @param {string} current The name of the current item, for the label on a phone, or `''`.
 * @returns {string} The HTML.
 */
function barSectionHtml(
  kind: 'packages' | 'modules',
  label: string,
  all: string,
  tabs: string,
  menu: string,
  current: string,
): string {
  const title = `<span class="tdc-bar-label">${icon(kind)}${label}</span>`;
  return `<div class="tdc-bar-section tdc-${kind}">
${kind === 'packages' ? title : ''}<ul class="tdc-tabs">${tabs}</ul>
<details class="tdc-more"><summary>${current === '' ? '' : `<span class="tdc-more-current">${escapeHtml(current)}</span>`}<span class="tdc-visually-hidden">${all}</span><span class="tdc-more-count" hidden></span>${icon('choose', true)}</summary>
<div class="tdc-more-menu"><ul class="tdc-more-list${kind === 'modules' ? ' tdc-tree-list' : ''}">${menu}</ul></div>
</details>
${kind === 'modules' ? title : ''}</div>`;
}

/**
 * @summary Writes the package bar: the documented packages, then the modules of the current package.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @returns {string} The HTML of the bar.
 */
function barRegion(site: ISiteContext, shell: IShell): IPageRegion {
  const url = (to: string): string => escapeUrl(relativeUrl(shell.path, to));
  const projects = site.model.projects.filter((project) => project.status === 'documented');
  const packageItem = (project: IProjectModel, withIcon: boolean): string => {
    const current = project.info.name === shell.project?.info.name ? ' aria-current="true"' : '';
    const text = `${withIcon ? icon('package', true) : ''}<span>${escapeHtml(project.info.name)}</span>`;
    return `<li><a href="${url(site.plan.projectPath(project))}"${current}>${text}</a></li>`;
  };
  const packages = barSectionHtml(
    'packages',
    site.i18n.t('nav.packages'),
    site.i18n.t('nav.allPackages'),
    projects.map((project) => packageItem(project, false)).join(''),
    projects.map((project) => packageItem(project, true)).join(''),
    shell.project?.info.name ?? '',
  );
  const project = shell.project;
  const entries = project === undefined ? [] : moduleTree(project);
  const tabs = entries
    .map((node) => {
      const page = project === undefined ? undefined : site.plan.modules.get(node.module);
      const current = moduleTrail([node], shell.module).length > 0 ? ' aria-current="true"' : '';
      return page === undefined || project === undefined
        ? ''
        : `<li><a href="${url(page.path)}"${current} title="${escapeHtml(node.module)}">${escapeHtml(moduleLabel(project, node))}</a></li>`;
    })
    .join('');
  const trail = moduleTrail(entries, shell.module);
  const here = trail.at(-1);
  const modules =
    project === undefined || entries.length === 0
      ? ''
      : barSectionHtml(
          'modules',
          site.i18n.t('nav.modules'),
          site.i18n.t('nav.allModules'),
          tabs,
          moduleTreeHtml(site, shell, project, entries),
          here === undefined ? '' : moduleLabel(project, here, trail.at(-2)),
        );
  return {
    label: site.i18n.text('nav.packagesAndModules'),
    html: `\n${packages}\n${modules}\n`,
  };
}

/**
 * @summary Writes the entries of "On this page", with the children of an entry in a nested list.
 * @param {readonly ITocEntry[]} entries The entries.
 * @returns {string} The HTML of the list items.
 */
function tocHtml(entries: readonly ITocEntry[]): string {
  const link = (entry: ITocEntry): string =>
    `<a href="#${escapeUrl(entry.id)}"${langAttributes(entry.lang)}>${escapeHtml(entry.label)}</a>`;
  return entries
    .map((entry) => {
      const children =
        entry.children === undefined || entry.children.length === 0
          ? ''
          : `<ul${entry.plain === true ? ' class="tdc-toc-plain"' : ''}>${tocHtml(entry.children)}</ul>`;
      return `<li>${link(entry)}${children}</li>`;
    })
    .join('');
}

/**
 * @summary What a choice of the Appearance panel can have beside its text.
 */
interface IChoiceExtras {
  /** The color of an accent. The choice is then a circle in this color. */
  readonly swatch?: string;
  /** What the choice does. It is the tooltip of the choice, and screen readers say it too. */
  readonly hint?: string;
}

/**
 * @summary Writes one group of choices of the Appearance panel, as radio buttons.
 * @description
 * The label shows a hint as its tooltip. The radio button has the same `title`, because a screen
 * reader takes the description of a control from the control, and not from its label.
 * @param {string} option The option name, for example `textStyle`.
 * @param {string} label The text of the group.
 * @param {string} groupIcon The icon name of the group.
 * @param {ReadonlyArray<readonly [value: string, text: string, extras?: IChoiceExtras]>} choices The values, their texts and what else they have.
 * @returns {string} The HTML.
 */
function choicesHtml(
  option: string,
  label: string,
  groupIcon: string,
  choices: ReadonlyArray<readonly [value: string, text: string, extras?: IChoiceExtras]>,
): string {
  const id = `tdc-option-${option}`;
  const items = choices
    .map(([value, text, { swatch, hint } = {}]) => {
      const tooltip = hint === undefined ? '' : ` title="${escapeHtml(hint)}"`;
      const input = `<input type="radio" name="${id}" value="${escapeHtml(value)}" data-option="${option}"${tooltip}>`;
      return swatch === undefined
        ? `<label${tooltip}>${input}${escapeHtml(text)}</label>`
        : `<label style="--tdc-swatch:${escapeHtml(swatch)}" title="${escapeHtml(text)}">${input}<span class="tdc-visually-hidden">${escapeHtml(text)}</span></label>`;
    })
    .join('');
  const kind = choices.some(([, , extras]) => extras?.swatch !== undefined) ? ' tdc-swatches' : '';
  return `<div class="tdc-option tdc-option-group" role="radiogroup" aria-labelledby="${id}"><span class="tdc-option-label" id="${id}">${icon(groupIcon)}${escapeHtml(label)}</span><div class="tdc-choices${kind}">${items}</div></div>`;
}

/**
 * @summary Writes one switch of the Appearance panel.
 * @param {string} option The option name, for example `glass`.
 * @param {string} label The text of the switch.
 * @param {string} switchIcon The icon name.
 * @returns {string} The HTML.
 */
function switchHtml(option: string, label: string, switchIcon: string): string {
  return `<label class="tdc-option"><span class="tdc-option-label">${icon(switchIcon)}${escapeHtml(label)}</span><input class="tdc-switch" type="checkbox" role="switch" data-option="${option}"></label>`;
}

/**
 * @summary Writes the Appearance panel of the deck (section 4 of `docs/DESIGN.md`).
 *
 * @description
 * The panel has the text size, the text style, the accent of the runtime set, the
 * surfaces, the color scheme (light, dark or system), liquid glass, high contrast and the
 * layout width. It is hidden in the HTML, because its controls need the base script, which
 * shows it.
 *
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML.
 */
function appearanceHtml(site: ISiteContext): string {
  const text = site.i18n.text;
  // A built-in accent has a message; an accent of the project keeps its own label.
  const accents = Object.entries(site.accents).map(([name, accent]) => {
    const key = `accent.${name}`;
    const label = text(key);
    return [name, label === key ? accent.label : label, { swatch: accent.light }] as const;
  });
  return `<section class="tdc-appearance" aria-labelledby="tdc-appearance-title" hidden>
<h2 class="tdc-panel-title" id="tdc-appearance-title">${icon('appearance')}${site.i18n.t('appearance.title')}</h2>
<div class="tdc-option tdc-option-group"><label class="tdc-option-label" for="tdc-font-scale">${icon('text-size')}${site.i18n.t('appearance.textSize')}</label><input id="tdc-font-scale" type="range" min="0.875" max="1.5" step="0.125" value="1" data-option="fontScale"></div>
${choicesHtml('textStyle', text('appearance.textStyle'), 'keyword', [
  ['regular', text('appearance.regular')],
  ['italic', text('appearance.italic')],
  ['bold', text('appearance.bold')],
])}
${choicesHtml('accent', text('appearance.accent'), 'accent', accents)}
${choicesHtml('surfaces', text('appearance.surfaces'), 'surfaces', [
  ['flat', text('appearance.flat')],
  ['outlined', text('appearance.outlined')],
  ['raised', text('appearance.raised'), { hint: text('appearance.raisedHint') }],
])}
${choicesHtml('colorScheme', text('appearance.colorScheme'), 'dark-mode', [
  ['light', text('appearance.light')],
  ['dark', text('appearance.dark')],
  ['system', text('appearance.system'), { hint: text('appearance.systemHint') }],
])}
${switchHtml('glass', text('appearance.liquidGlass'), 'liquid-glass')}
${switchHtml('contrast', text('appearance.highContrast'), 'high-contrast')}
${choicesHtml('width', text('appearance.layoutWidth'), 'layout-width', [
  ['compact', text('appearance.compact')],
  ['comfort', text('appearance.comfort')],
  ['wide', text('appearance.wide')],
])}
<button type="button" data-option-reset>${site.i18n.t('appearance.reset')}</button>
</section>`;
}

/**
 * @summary Writes the news section: the newest entries that the build loaded.
 * @description The enhanced layer loads the feed again over HTTP and replaces the entries.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML, or `''` when the site has no news.
 */
function newsHtml(site: ISiteContext): string {
  const news = site.news;
  if (news === undefined) {
    return '';
  }
  const count = news.count ?? 3;
  const items = news.items.slice(0, count).map((item) => {
    const date = new Date(`${item.date}T00:00:00Z`).toLocaleDateString(site.locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const meta =
      item.label === undefined ? date : site.i18n.text('news.meta', { label: item.label, date });
    const title =
      item.url === undefined
        ? escapeHtml(item.title)
        : `<a href="${escapeUrl(item.url)}">${escapeHtml(item.title)}</a>`;
    return `<li><p class="tdc-news-meta">${escapeHtml(meta)}</p><h3 class="tdc-news-title">${title}</h3></li>`;
  });
  const live =
    news.url !== undefined && /^https?:/i.test(news.url)
      ? ` data-news-url="${escapeUrl(news.url)}" data-news-count="${count}"`
      : '';
  return `<section class="tdc-news" id="news"${live}><h2 class="tdc-section-title">${icon('news')}${site.i18n.t('section.news')}</h2><ul class="tdc-news-list">${items.join('')}</ul></section>`;
}

/**
 * @summary Writes the header links of the config, before the links to the site pages.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML.
 */
function headerLinksHtml(site: ISiteContext): string {
  return site.headerLinks
    .map((link) => {
      const external = /^[a-z][a-z0-9+.-]*:/i.test(link.href);
      const linkIcon = link.icon ?? (external ? 'external-link' : undefined);
      const description =
        link.description === undefined ? '' : ` title="${escapeHtml(link.description)}"`;
      return `<a href="${escapeUrl(link.href)}"${description}${external ? ' rel="noopener"' : ''}>${linkIcon === undefined ? '' : icon(linkIcon)}<span>${escapeHtml(link.label)}</span></a>`;
    })
    .join('\n');
}

/**
 * @summary Writes the floating pill of social links, when the config has any.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML, or `''`.
 */
function socialRegion(site: ISiteContext): IPageRegion | undefined {
  const kinds: ReadonlyArray<keyof ISocialLinks> = ['repository', 'chat', 'video', 'feed'];
  const links = kinds.flatMap((key) => {
    const href = site.social[key];
    const label = site.i18n.t(`social.${key}`);
    return href === undefined
      ? []
      : [
          `<a href="${escapeUrl(href)}" aria-label="${label}" title="${label}" rel="noopener">${icon(key)}</a>`,
        ];
  });
  return links.length === 0
    ? undefined
    : { label: site.i18n.text('nav.community'), html: links.join('') };
}

/**
 * @summary Writes the symbol search of the header (M6), and the search button of small screens.
 *
 * @description
 * The form is a search landmark with a labelled search field, a status line that screen
 * readers announce, and a panel of result links. The base script loads the index on first
 * use and fills the panel. With no script, the form opens the A–Z index, where the browser
 * can find a name. On tablets and phones, the search button opens the form.
 *
 * @param {ISiteContext} site The site.
 * @param {(to: string) => string} url Makes the relative URL of a site path from the page.
 * @returns {string} The HTML.
 */
function searchHtml(site: ISiteContext, url: (to: string) => string): string {
  const prompt = site.i18n.t('search.prompt');
  return `<form class="tdc-search" role="search" action="${url(site.plan.index)}" method="get" data-search-index="${url(`${site.plan.version}/data/search/${site.locale}.js`)}?v=${site.build}"${site.searchWorker === true ? ' data-search-worker' : ''}>
<label class="tdc-visually-hidden" for="tdc-search-input">${prompt}</label>
${icon('search')}
<input class="tdc-search-input" id="tdc-search-input" type="search" name="q" placeholder="${prompt}" autocomplete="off" spellcheck="false" aria-controls="tdc-search-results" aria-describedby="tdc-search-status">
<kbd class="tdc-search-key" aria-hidden="true">/</kbd>
<p class="tdc-visually-hidden" id="tdc-search-status" role="status"></p>
<div class="tdc-search-panel" id="tdc-search-results" hidden><ul class="tdc-search-list"></ul></div>
</form>
<a class="tdc-search-open" href="${url(site.plan.index)}" aria-label="${site.i18n.t('search.open')}">${icon('search')}</a>`;
}

/**
 * @summary Returns the path of the same page in another locale.
 * @description Every locale has the same pages under its own folder, `<version>/<locale>/`.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {string} locale The other locale.
 * @returns {string} The output path in the other locale.
 * @internal
 */
export function localePath(site: ISiteContext, path: string, locale: string): string {
  const prefix = `${site.plan.prefix}/`;
  return path.startsWith(prefix)
    ? `${site.plan.version}/${locale}/${path.slice(prefix.length)}`
    : path;
}

/**
 * @summary Writes the language picker of the header: the language of the page, and links to the same page in the other languages.
 * @description A site with one locale has no picker. The links work with no script.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @returns {string} The HTML, or `''`.
 */
function languageHtml(site: ISiteContext, shell: IShell): string {
  if (site.locales.length < 2) {
    return '';
  }
  const items = site.locales
    .map((locale) => {
      const current = locale === site.locale ? ' aria-current="true"' : '';
      return `<li><a href="${escapeUrl(relativeUrl(shell.path, localePath(site, shell.path, locale)))}" hreflang="${escapeHtml(locale)}" lang="${escapeHtml(locale)}"${current}>${escapeHtml(languageName(locale))}</a></li>`;
    })
    .join('');
  return `<details class="tdc-more tdc-language"><summary>${icon('language')}<span class="tdc-language-name">${escapeHtml(languageName(site.locale))}</span><span class="tdc-visually-hidden">${site.i18n.t('nav.language')}</span></summary>
<div class="tdc-more-menu"><ul class="tdc-more-list">${items}</ul></div>
</details>`;
}

/**
 * @summary Writes the version of the page in the header: a link to the list of every version.
 * @description
 * `versions.js` puts a menu in its place. The link works with no script, in a browser with no
 * popover, and when the list cannot load.
 * @param {ISiteContext} site The site.
 * @param {(to: string) => string} url Makes the relative URL of a site path from the page.
 * @returns {string} The HTML.
 */
function versionHtml(site: ISiteContext, url: (to: string) => string): string {
  return `<a class="tdc-version" href="${url(versionsPath(site.locale))}">${icon('since', true)}<span class="tdc-visually-hidden">${site.i18n.t('version.label')}</span> <bdi>${escapeHtml(site.plan.version)}</bdi></a>`;
}

/**
 * @summary Writes the account part of the header: the sign-in button, and the menu of a signed-in reader.
 * @description Both are hidden until `assets/js/sign-in.js` knows if the reader has a session.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML, or `''` for a site with no sign-in.
 */
function accountHtml(site: ISiteContext): string {
  const t = site.i18n.t;
  return site.signIn === undefined
    ? ''
    : `<button type="button" class="tdc-sign-in" hidden>${icon('user')}<span>${t('signIn.open')}</span></button>
<details class="tdc-more tdc-account" hidden><summary>${icon('user')}<span class="tdc-account-name" aria-hidden="true"></span><span class="tdc-visually-hidden tdc-account-label"></span></summary>
<div class="tdc-more-menu"><ul class="tdc-more-list"><li><button type="button" class="tdc-log-out">${t('signIn.logOut')}</button></li></ul></div>
</details>
`;
}

/**
 * @summary Writes the shared layout of every page: a document, or a record for a framework project.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @returns {string} The file of the page.
 * @internal
 */
export function layout(site: ISiteContext, shell: IShell): string {
  const url = (to: string): string => escapeUrl(relativeUrl(shell.path, to));
  const { version } = site.plan;
  const crumbs = shell.crumbs
    .map((crumb, index) =>
      crumb.path === undefined || index === shell.crumbs.length - 1
        ? `<li${index === shell.crumbs.length - 1 ? ' aria-current="page"' : ''}>${escapeHtml(crumb.label)}</li>`
        : `<li><a href="${url(crumb.path)}">${escapeHtml(crumb.label)}</a></li>`,
    )
    .join('');
  const { t, text } = site.i18n;
  const notice = site.iconNotice
    ? `<div class="tdc-banner tdc-icons-notice" role="note">${icon('info')}<p>${t(
        'notice.icons',
        {},
        {
          package: '<code>@jetbrains/icons</code>',
          license: `<a href="${url(`${version}/assets/icons/LICENSE-jetbrains-icons.txt`)}">${t('notice.license')}</a>`,
        },
      )}</p><button type="button" class="tdc-banner-close" data-notice="icons" hidden>${icon('close', true)}${t('notice.close')}</button></div>\n`
    : '';
  const place: IBrandPlace = {
    folder: version,
    build: site.build,
    ...(site.brand === undefined ? {} : { brand: site.brand }),
  };
  const icons = brandIcons(place);
  const news = shell.news === true ? newsHtml(site) : '';
  const toc = tocHtml(
    news === '' ? shell.toc : [...shell.toc, { id: 'news', label: text('section.news') }],
  );
  const social = socialRegion(site);
  return site.writer.page({
    path: shell.path,
    lang: site.locale,
    dir: site.i18n.direction,
    title: text('site.pageTitle', { page: shell.title, site: site.title }),
    layout: shell.wide === true ? 'wide' : 'page',
    attributes: {
      'data-prefix': site.plan.prefix,
      'data-version': version,
      'data-build': site.build,
      'data-page': shell.path.slice(site.plan.prefix.length + 1),
      'data-guide': relativeUrl(shell.path, site.plan.guide),
      'data-cards': `${relativeUrl(shell.path, `${version}/data/cards/${site.locale}.js`)}?v=${site.build}`,
      ...(shell.isLocked === true ? { 'data-locked': '' } : {}),
    },
    alternates: Object.fromEntries(
      site.locales.map((locale) => [locale, localePath(site, shell.path, locale)]),
    ),
    ...(icons.length === 0 ? {} : { icons }),
    ...(site.fontsHref === undefined ? {} : { fonts: site.fontsHref }),
    build: site.build,
    styles: [`${version}/assets/css/site.css`],
    scripts: [
      `${version}/assets/js/theme.js`,
      `${version}/assets/js/base.js`,
      `${version}/data/i18n/${site.locale}.js`,
      `${version}/assets/js/versions.js`,
      ...(site.signIn === undefined ? [] : [site.signIn.data]),
      ...(shell.project === undefined ? [] : [`${version}/data/nav/${navFileOf(shell.project)}`]),
    ],
    skip: text('site.skip'),
    notice,
    header: `<a class="tdc-menu" href="#tdc-nav" aria-label="${t('nav.openNavigation')}">${icon('menu')}</a>
${brandHtml(place, site.title, url(site.plan.overview), url)}
<span class="tdc-spacer"></span>
${searchHtml(site, url)}
<span class="tdc-spacer"></span>
<nav class="tdc-header-links" aria-label="${t('nav.site')}">
${headerLinksHtml(site)}
${site.plan.resourceIndex === undefined ? '' : `<a href="${url(site.plan.resourceIndex)}"${shell.path === site.plan.resourceIndex ? ' aria-current="page"' : shell.resource === true ? ' aria-current="true"' : ''}>${icon('resources')}<span>${t('nav.resources')}</span></a>`}
<a href="${url(site.plan.tree)}"${shell.path === site.plan.tree ? ' aria-current="page"' : ''}>${icon('hierarchy')}<span>${t('nav.tree')}</span></a>
<a href="${url(site.plan.deprecated)}"${shell.path === site.plan.deprecated ? ' aria-current="page"' : ''}>${icon('deprecated')}<span>${t('nav.deprecated')}</span></a>
<a href="${url(site.plan.index)}"${shell.path === site.plan.index ? ' aria-current="page"' : ''}>${icon('index')}<span>${t('nav.index')}</span></a>
</nav>
${versionHtml(site, url)}
${languageHtml(site, shell)}
${accountHtml(site)}<a class="tdc-sheet-open" href="#tdc-rail" aria-label="${t('nav.contentsAndAppearance')}">${icon('appearance')}</a>`,
    bar: barRegion(site, shell),
    sidebar: {
      label: text('nav.symbols'),
      html: `
<a class="tdc-menu" href="#tdc-nav" aria-label="${t('nav.openSidebar')}">${icon('sidebar-expand')}</a>
<a class="tdc-drawer-close" href="#main" aria-label="${t('nav.closeNavigation')}">${icon('close')}</a>
${shell.sidebar ?? sidebarHtml(site, shell)}
`,
    },
    main: `<nav class="tdc-breadcrumbs" aria-label="${t('nav.breadcrumbs')}"><ol>${crumbs}</ol></nav>
${shell.main}
${news}
<footer class="tdc-footer"><p>${escapeHtml(site.footer)}</p></footer>`,
    rail: {
      label: text('nav.rail'),
      html: `<div>
<a class="tdc-drawer-close" href="#main" aria-label="${t('nav.closeSheet')}">${icon('close')}</a>
${toc === '' ? '' : `<h2 class="tdc-panel-title">${icon('contents')}${t('nav.onThisPage')}</h2>\n<ul class="tdc-toc">${toc}</ul>`}
${appearanceHtml(site)}
</div>`,
    },
    ...(social === undefined ? {} : { social }),
  });
}

/**
 * @summary Makes the page for an address that the site does not have. Only a framework project needs it.
 * @param {ISiteContext} site The site.
 * @returns {string} The file of the page.
 * @internal
 */
export function notFoundPage(site: ISiteContext): string {
  const { t, text } = site.i18n;
  const path = `${site.plan.prefix}/${NOT_FOUND}`;
  const title = text('notFound.title');
  const link = (to: string, key: string): string =>
    `<li><a href="${escapeUrl(relativeUrl(path, to))}">${t(key)}</a></li>`;
  return layout(site, {
    path,
    title,
    crumbs: [{ label: text('nav.overview'), path: site.plan.overview }, { label: title }],
    main: `<article class="tdc-overview">${titleHtml([], escapeHtml(title), '', false)}
<p>${t('notFound.text')}</p>
<ul>${link(site.plan.overview, 'nav.overview')}${link(site.plan.index, 'nav.index')}</ul></article>`,
    toc: [],
  });
}

/**
 * @summary Returns the file name of the sidebar data of a project.
 * @param {IProjectModel} project The project.
 * @returns {string} The file name, for example `~40fx~2flib.js`.
 * @public
 */
export function navFileOf(project: IProjectModel): string {
  return `${[...project.info.name].map((char) => (/[A-Za-z0-9._-]/.test(char) ? char : `~${char.codePointAt(0)?.toString(16)}`)).join('')}.js`;
}

/**
 * @summary Writes the badges of a symbol: modifiers, release tags, deprecation and version, each with its icon.
 * @param {ISiteContext} site The site, for the names of the badges.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {string} The HTML of the badge list, or `''`.
 * @internal
 */
export function badgesHtml(site: ISiteContext, symbol: IDocSymbol): string {
  const text = site.i18n.text;
  const badges: Array<readonly [name: string, label: string]> = symbol.modifiers.map(
    (modifier) => [modifier, text(`modifier.${modifier}`)] as const,
  );
  for (const tag of ['deprecated', 'beta', 'alpha', 'experimental', 'internal']) {
    if (blocksOf(symbol.doc, tag).length > 0) {
      badges.push([tag, text(`modifier.${tag}`)]);
    }
  }
  if (symbol.since !== undefined) {
    badges.push(['since', text('doc.since', { version: symbol.since })]);
  }
  if (badges.length === 0) {
    return '';
  }
  // Each badge is an icon. The icons overlap like an avatar group, and a badge widens to
  // show its text on hover or keyboard focus. The text stays in the page for screen readers.
  const items = badges.map(([name, label]) => {
    const badgeIcon = Object.hasOwn(BADGE_ICONS, name) ? (BADGE_ICONS[name] as string) : name;
    return `<li class="tdc-badge" data-badge="${escapeHtml(name)}" tabindex="0" title="${escapeHtml(label)}">${icon(badgeIcon, true)}<span class="tdc-badge-text">${escapeHtml(label)}</span></li>`;
  });
  return `<ul class="tdc-badges" aria-label="${site.i18n.t('doc.badges')}">${items.join('')}</ul>`;
}

/**
 * @summary Writes the title row of a page: the stacked icons, the name and the badges.
 * @param {readonly string[]} icons The icon names, from the main one. More than one stack like an avatar group.
 * @param {string} name The HTML of the name, already escaped.
 * @param {string} badges The HTML of the badges, or `''`.
 * @param {boolean} [code] `true` to set the name in code font. Default: `true`.
 * @returns {string} The HTML.
 * @internal
 */
export function titleHtml(
  icons: readonly string[],
  name: string,
  badges: string,
  code = true,
): string {
  const stack =
    icons.length === 0
      ? ''
      : `<span class="tdc-stack">${icons.map((each) => icon(each)).join('')}</span>`;
  return `<div class="tdc-title">${stack}<h1${code ? '' : ' class="tdc-heading-text"'}>${name}</h1>${badges}</div>`;
}

/**
 * @summary Writes a list of block tags with a title, such as the `@throws` or `@see` of a symbol.
 * @param {string} title The HTML of the title of the list.
 * @param {readonly IBlockTagNode[]} blocks The blocks.
 * @param {IRenderContext} context The link context.
 * @param {(block: IBlockTagNode) => string} [prefix] Writes the part before the content of a block.
 * @returns {string} The HTML, or `''` when there are no blocks.
 */
function blockList(
  title: string,
  blocks: readonly IBlockTagNode[],
  context: IRenderContext,
  prefix: (block: IBlockTagNode) => string = () => '',
): string {
  if (blocks.length === 0) {
    return '';
  }
  const items = blocks
    .map((block) => `<li>${prefix(block)}${inlineHtml(block.content, context)}</li>`)
    .join('');
  return `<h4 class="tdc-block-title">${title}</h4><ul class="tdc-block-list">${items}</ul>`;
}

/**
 * @summary Writes the notes of a comment that say why a symbol is deprecated.
 * @param {ISiteContext} site The site.
 * @param {IDocComment | undefined} doc The comment.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML, or `''`.
 */
function deprecatedHtml(
  site: ISiteContext,
  doc: IDocComment | undefined,
  context: IRenderContext,
): string {
  return blocksOf(doc, 'deprecated')
    .map(
      (block) =>
        `<div class="tdc-callout" data-callout="deprecated"><p><strong>${site.i18n.t('doc.deprecated')}</strong></p>${inlineHtml(block.content, context)}</div>`,
    )
    .join('');
}

/**
 * @summary Writes the blocks of a comment after its parameters: type parameters, returns, throws, examples, notes and see-also.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocComment | undefined} doc The comment of a symbol, or of one overload.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML.
 */
function blocksHtml(
  site: ISiteContext,
  path: string,
  doc: IDocComment | undefined,
  context: IRenderContext,
): string {
  const t = site.i18n.t;
  const href = (target: ILinkTarget): string | undefined => hrefOf(site, path, target);
  const parts: string[] = [];
  parts.push(
    blockList(
      t('doc.typeParameters'),
      blocksOf(doc, 'template'),
      context,
      (block) => `<code>${escapeHtml(block.parameter?.name ?? '')}</code> `,
    ),
  );
  parts.push(blockList(t('doc.returns'), blocksOf(doc, 'returns'), context));
  parts.push(
    blockList(t('doc.throws'), blocksOf(doc, 'throws'), context, (block) =>
      block.type === undefined ? '' : `<code>${escapeHtml(block.type.text)}</code> `,
    ),
  );
  parts.push(blockList(t('doc.default'), blocksOf(doc, 'defaultValue'), context));
  for (const example of blocksOf(doc, 'example')) {
    parts.push(
      `<div class="tdc-example">${example.title === undefined ? '' : `<p class="tdc-example-title">${escapeHtml(example.title)}</p>`}${inlineHtml(example.content, context)}</div>`,
    );
  }
  parts.push(blockList(t('doc.notes'), blocksOf(doc, 'note'), context));
  for (const [name, blocks] of otherBlocks(doc)) {
    // The tag "@rateLimit" gives the title "Rate limit". A project can have any tag, so it has no translation.
    const words = name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase();
    const title = escapeHtml(`${words.charAt(0).toUpperCase()}${words.slice(1)}`);
    parts.push(
      blockList(title, blocks, context, (block) =>
        block.type === undefined ? '' : `<code>${escapeHtml(block.type.text)}</code> `,
      ),
    );
  }
  parts.push(
    blockList(t('doc.seeAlso'), blocksOf(doc, 'see'), context, (block) => {
      if (block.reference === undefined) {
        return '';
      }
      const target = site.linkAt(context.file, block.range.start);
      const url = target === undefined ? undefined : href(target);
      const label = `<code>${escapeHtml(block.reference.text)}</code>`;
      return url === undefined ? `${label} ` : `<a href="${escapeUrl(url)}">${label}</a> `;
    }),
  );
  return parts.join('');
}

/**
 * @summary Writes the details of a symbol: deprecation, summary, description, signatures, parameters, returns, throws, examples and see-also.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} symbol The symbol.
 * @param {boolean} [lead] `true` for the symbol of the page: the summary comes first, in large text, as in the deck. Default: `false`.
 * @returns {string} The HTML.
 */
function detailsHtml(site: ISiteContext, path: string, symbol: IDocSymbol, lead = false): string {
  const context = renderContext(site, path, docFileOf(site, symbol));
  const doc = docOf(site, symbol);
  const t = site.i18n.t;
  const href = (target: ILinkTarget): string | undefined => hrefOf(site, path, target);
  const parts: string[] = [];
  const signatures = signaturesHtml(symbol, href);
  const hasOwnDocs =
    signatures.length > 1 && symbol.signatures?.some((signature) => signature.doc !== undefined);
  if (hasOwnDocs !== true) {
    parts.push(deprecatedHtml(site, doc, context));
  }
  if (lead) {
    const summary = summaryHtml(doc, context);
    parts.push(summary === '' ? '' : `<div class="tdc-summary">${summary}</div>`);
  }
  if (hasOwnDocs === true) {
    // Each overload has its own comment. An overload with no comment shows its signature.
    symbol.signatures?.forEach((signature, index) => {
      const own = docOf(site, symbol, index);
      const place = renderContext(site, path, signature.source.file);
      const names = signature.parameters.map((parameter) => parameter.name);
      parts.push(
        `<div class="tdc-overload"><pre class="tdc-signature" tabindex="0"><code>${signatures[index] ?? ''}</code></pre>`,
        deprecatedHtml(site, own, place),
        summaryHtml(own, place),
        descriptionHtml(own, place),
        parametersHtml(site, own, names, place),
        blocksHtml(site, path, own, place),
        '</div>',
      );
    });
  } else {
    parts.push(
      signatures
        .map(
          (signature) => `<pre class="tdc-signature" tabindex="0"><code>${signature}</code></pre>`,
        )
        .join(''),
    );
    parts.push(lead ? '' : summaryHtml(doc, context));
    parts.push(descriptionHtml(doc, context));
    parts.push(
      parametersHtml(
        site,
        doc,
        symbol.signatures?.[0]?.parameters.map((parameter) => parameter.name) ?? [],
        context,
      ),
      blocksHtml(site, path, doc, context),
    );
  }
  if (symbol.decorators.length > 0) {
    const items = symbol.decorators.map((decorator) => {
      const url = decorator.target === undefined ? undefined : href({ ref: decorator.target });
      const name = `@${escapeHtml(decorator.name)}`;
      const args =
        decorator.arguments.length === 0
          ? ''
          : `(${decorator.arguments.map((argument) => escapeHtml(argument.text)).join(', ')})`;
      return `<li><code>${url === undefined ? name : `<a href="${escapeUrl(url)}">${name}</a>`}${args}</code></li>`;
    });
    parts.push(
      `<h4 class="tdc-block-title">${t('doc.decorators')}</h4><ul class="tdc-block-list">${items.join('')}</ul>`,
    );
  }
  if (symbol.inheritedFrom !== undefined) {
    const url = href({ ref: symbol.inheritedFrom });
    const label = `<code>${escapeHtml(symbol.inheritedFrom)}</code>`;
    parts.push(
      `<p class="tdc-inherited">${t('doc.inheritedFrom', {}, { source: url === undefined ? label : `<a href="${escapeUrl(url)}">${label}</a>` })}</p>`,
    );
  }
  return parts.join('');
}

/**
 * @summary Writes the parameter table of a comment, in the order of the parameters.
 * @param {ISiteContext} site The site, for the titles.
 * @param {IDocComment | undefined} doc The comment with the `@param` blocks.
 * @param {readonly string[]} names The parameter names of the signature.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML table, or `''` when no parameter is documented.
 */
function parametersHtml(
  site: ISiteContext,
  doc: IDocComment | undefined,
  names: readonly string[],
  context: IRenderContext,
): string {
  const params = blocksOf(doc, 'param');
  if (params.length === 0) {
    return '';
  }
  const ordered = [...params].sort((a, b) => {
    const index = (block: IBlockTagNode): number => {
      const position = names.indexOf(block.parameter?.name.split('.')[0] ?? '');
      return position < 0 ? names.length : position;
    };
    return index(a) - index(b);
  });
  const rows = ordered
    .map(
      (block) =>
        `<tr><th scope="row"><code>${escapeHtml(block.parameter?.name ?? '')}</code></th><td>${inlineHtml(block.content, context)}</td></tr>`,
    )
    .join('');
  const t = site.i18n.t;
  return `<h4 class="tdc-block-title">${t('doc.parameters')}</h4><table class="tdc-params"><thead><tr><th scope="col">${t('doc.name')}</th><th scope="col">${t('doc.description')}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/**
 * @summary Returns the label of a member in "On this page": its name, with `()` for a callable member.
 * @param {IDocSymbol} member The member.
 * @returns {string} The label, for example `enqueue()`.
 */
function memberLabel(member: IDocSymbol): string {
  return member.signatures === undefined || member.signatures.length === 0
    ? member.name
    : `${member.name}()`;
}

/**
 * @summary Writes the members of a symbol, in groups, each with an anchor.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} top The top-level symbol of the page.
 * @param {IDocSymbol} owner The symbol whose members to write.
 * @param {number} level The heading level of the group titles.
 * @param {ITocEntry[]} toc The entries of "On this page", to add to.
 * @returns {string} The HTML.
 */
function membersHtml(
  site: ISiteContext,
  path: string,
  top: IDocSymbol,
  owner: IDocSymbol,
  level: number,
  toc: ITocEntry[],
): string {
  const members = (owner.members ?? [])
    .map((ref) => site.model.symbols[ref])
    // As in Javadoc, private members are not part of the API, so the page does not show them.
    .filter((member): member is IDocSymbol => member !== undefined && !isPrivate(member));
  let html = '';
  for (const [id, label, groupIcon, kinds] of MEMBER_GROUPS) {
    const group = members.filter((member) => kinds.includes(member.kind));
    if (group.length === 0) {
      continue;
    }
    const groupId = owner === top ? id : `${anchorFor(owner.id.slice(top.id.length))}-${id}`;
    const children: ITocEntry[] = [];
    html += `<details class="tdc-members tdc-accordion" id="${escapeHtml(groupId)}" open><summary><h${level} class="tdc-section-title">${icon(groupIcon)}${site.i18n.t(label)}</h${level}></summary>`;
    for (const member of group) {
      const anchor = anchorFor(member.id.slice(top.id.length));
      // The members of an object type, such as `commands: { … }`, are under their property.
      const inner: ITocEntry[] = [];
      const innerHtml = membersHtml(site, path, top, member, Math.min(level + 2, 6), inner);
      children.push({
        id: anchor,
        label: memberLabel(member),
        ...(inner.length === 0 ? {} : { children: inner.flatMap((group) => group.children ?? []) }),
      });
      const heading = Math.min(level + 1, 6);
      html += `<section class="tdc-member" id="${escapeHtml(anchor)}" data-kind="${escapeHtml(member.kind)}">`;
      html += `<h${heading} class="tdc-member-name">${icon(member.kind, true)}<code>${escapeHtml(member.name)}</code><a class="tdc-anchor" href="#${escapeUrl(anchor)}" aria-label="${site.i18n.t('doc.linkTo', { name: member.name })}">#</a>${sourceLinkHtml(site, member)}</h${heading}>${badgesHtml(site, member)}`;
      html += detailsHtml(site, path, member);
      html += innerHtml;
      html += '</section>';
    }
    html += '</details>';
    toc.push({ id: groupId, label: site.i18n.text(label), children });
  }
  return html;
}

/**
 * @summary Writes one `extends` or `implements` entry: a link to its page, or its text.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IHeritageLink} link The entry.
 * @returns {string} The HTML.
 * @internal
 */
export function heritageLinkHtml(site: ISiteContext, path: string, link: IHeritageLink): string {
  const target = link.ref === undefined ? undefined : site.plan.pathOf({ ref: link.ref });
  const text = `<code>${escapeHtml(link.text)}</code>`;
  return target === undefined
    ? text
    : `<a href="${escapeUrl(relativeUrl(path, target))}">${text}</a>`;
}

/**
 * @summary Writes links to symbols by reference, with the kind icon of each, sorted by name.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {readonly TSymbolRef[]} refs The symbol references.
 * @returns {string} The HTML of the list items.
 */
function symbolLinksHtml(site: ISiteContext, path: string, refs: readonly TSymbolRef[]): string {
  return refs
    .flatMap((ref) => {
      const symbol = site.model.symbols[ref];
      const target = site.plan.pathOf({ ref });
      return symbol === undefined || target === undefined ? [] : [{ symbol, target }];
    })
    .sort((a, b) => a.symbol.page.name.localeCompare(b.symbol.page.name))
    .map(
      ({ symbol, target }) =>
        `<li><a href="${escapeUrl(relativeUrl(path, target))}">${icon(symbol.kind, true)}<code>${escapeHtml(symbol.page.name)}</code></a></li>`,
    )
    .join('');
}

/**
 * @summary Writes the hierarchy of a class or an interface, as in Javadoc: its bases, its interfaces, its subtypes and its implementers.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} symbol The symbol of the page.
 * @param {ITocEntry[]} toc The entries of "On this page", to add to.
 * @returns {string} The HTML, or `''` when the symbol has no relations.
 */
function hierarchyHtml(
  site: ISiteContext,
  path: string,
  symbol: IDocSymbol,
  toc: ITocEntry[],
): string {
  const relations = site.relations;
  const rows: string[] = [];
  const bases = relations.extends.get(symbol.id) ?? [];
  if (bases.length > 0) {
    let items: string[];
    if (symbol.kind === 'class') {
      // Follow the base classes up, so the reader sees the whole chain, as in Javadoc.
      items = [];
      const visited = new Set<TSymbolRef>([symbol.id]);
      let base: IHeritageLink | undefined = bases[0];
      while (base !== undefined) {
        items.push(heritageLinkHtml(site, path, base));
        if (base.ref === undefined || visited.has(base.ref)) {
          break;
        }
        visited.add(base.ref);
        base = relations.extends.get(base.ref)?.[0];
      }
    } else {
      items = bases.map((each) => heritageLinkHtml(site, path, each));
    }
    const label = site.i18n.t(
      symbol.kind === 'class' ? 'hierarchy.superclasses' : 'hierarchy.extends',
    );
    rows.push(`<dt>${label}</dt><dd>${items.join(', ')}</dd>`);
  }
  const interfaces = relations.implements.get(symbol.id) ?? [];
  if (interfaces.length > 0) {
    const items = interfaces.map((each) => heritageLinkHtml(site, path, each));
    rows.push(`<dt>${site.i18n.t('hierarchy.implements')}</dt><dd>${items.join(', ')}</dd>`);
  }
  const subtypes = relations.subtypes.get(symbol.id) ?? [];
  if (subtypes.length > 0) {
    const label = site.i18n.t(
      symbol.kind === 'class' ? 'hierarchy.subclasses' : 'hierarchy.subinterfaces',
    );
    rows.push(
      `<dt>${label}</dt><dd><ul class="tdc-inline-list">${symbolLinksHtml(site, path, subtypes)}</ul></dd>`,
    );
  }
  const implementers = relations.implementers.get(symbol.id) ?? [];
  if (implementers.length > 0) {
    rows.push(
      `<dt>${site.i18n.t('hierarchy.implementers')}</dt><dd><ul class="tdc-inline-list">${symbolLinksHtml(site, path, implementers)}</ul></dd>`,
    );
  }
  if (rows.length === 0) {
    return '';
  }
  toc.push({ id: 'hierarchy', label: site.i18n.text('section.hierarchy') });
  return `<section id="hierarchy"><h2 class="tdc-section-title">${icon('hierarchy')}${site.i18n.t('section.hierarchy')}</h2><dl class="tdc-facts">${rows.join('')}</dl></section>`;
}

/**
 * @summary Writes the members that a class or an interface has from its bases, as in Javadoc: a list of links for each base.
 * @description
 * The nearest base comes first, and a member that is declared again is not in the list. A base
 * with no page, such as `Error` of JavaScript, is in the hierarchy only.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} symbol The symbol of the page.
 * @param {ITocEntry[]} toc The entries of "On this page", to add to.
 * @returns {string} The HTML, or `''` when nothing is inherited.
 */
function inheritedHtml(
  site: ISiteContext,
  path: string,
  symbol: IDocSymbol,
  toc: ITocEntry[],
): string {
  const { model, relations, plan, i18n } = site;
  const keyOf = (member: IDocSymbol): string =>
    `${member.modifiers.includes('static') ? '.' : '#'}${member.name}`;
  const membersOf = (owner: IDocSymbol | undefined): IDocSymbol[] =>
    (owner?.members ?? []).flatMap((ref) => model.symbols[ref] ?? []);
  const known = new Set(membersOf(symbol).map(keyOf));
  const visited = new Set<TSymbolRef>([symbol.id]);
  const bases = [...(relations.extends.get(symbol.id) ?? [])];
  const rows: string[] = [];
  // The list grows while the loop reads it: the bases of a base come after it.
  for (const base of bases) {
    if (base.ref === undefined || visited.has(base.ref)) {
      continue;
    }
    visited.add(base.ref);
    bases.push(...(relations.extends.get(base.ref) ?? []));
    const members = membersOf(model.symbols[base.ref])
      .filter(
        (member) =>
          member.kind !== 'constructor' && !isPrivate(member) && !known.has(keyOf(member)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    const items = members.flatMap((member) => {
      known.add(keyOf(member));
      const target = plan.pathOf({ ref: member.id });
      return target === undefined
        ? []
        : [
            `<li><a href="${escapeUrl(relativeUrl(path, target))}">${icon(member.kind, true)}<code>${escapeHtml(member.name)}</code></a></li>`,
          ];
    });
    if (items.length > 0) {
      const from = i18n.t('inherited.from', {}, { name: heritageLinkHtml(site, path, base) });
      rows.push(`<dt>${from}</dt><dd><ul class="tdc-inline-list">${items.join('')}</ul></dd>`);
    }
  }
  if (rows.length === 0) {
    return '';
  }
  toc.push({ id: 'inherited', label: i18n.text('section.inherited') });
  return `<section id="inherited"><h2 class="tdc-section-title">${icon('hierarchy')}${i18n.t('section.inherited')}</h2><dl class="tdc-facts tdc-facts-wide">${rows.join('')}</dl></section>`;
}

/**
 * @summary Writes the place of a symbol in the source: a link to the repository when the site has its address.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {string} The HTML.
 */
function sourceHtml(site: ISiteContext, symbol: IDocSymbol): string {
  const { file, line } = symbol.source;
  const place = `<code>${escapeHtml(file)}:${line}</code>`;
  const url = site.sourceUrl?.(file, line);
  return url === undefined ? place : `<a href="${escapeUrl(url)}" rel="noopener">${place}</a>`;
}

/**
 * @summary Writes the link from the heading of a member to its line in the repository.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} member The member.
 * @returns {string} The HTML, or `''` for a site with no address of the repository.
 */
function sourceLinkHtml(site: ISiteContext, member: IDocSymbol): string {
  const url = site.sourceUrl?.(member.source.file, member.source.line);
  const label = site.i18n.t('doc.sourceOf', { name: member.name });
  return url === undefined
    ? ''
    : `<a class="tdc-source-link" href="${escapeUrl(url)}" rel="noopener" aria-label="${label}" title="${label}">${icon('repository', true)}</a>`;
}

/**
 * @summary Writes the link to the "Use" page of a symbol, when other symbols use it.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} symbol The symbol of the page.
 * @param {ITocEntry[]} toc The entries of "On this page", to add to.
 * @returns {string} The HTML, or `''` when nothing uses the symbol.
 */
function usesLinkHtml(
  site: ISiteContext,
  path: string,
  symbol: IDocSymbol,
  toc: ITocEntry[],
): string {
  const uses = site.relations.uses.get(symbol.id) ?? [];
  const target = site.plan.usePathOf(symbol.id);
  if (uses.length === 0 || target === undefined) {
    return '';
  }
  toc.push({ id: 'uses', label: site.i18n.text('section.uses') });
  const users = new Set(uses.map((use) => use.by)).size;
  const text = site.i18n.t(
    'uses.link',
    { count: users },
    { name: `<code>${escapeHtml(symbol.page.name)}</code>` },
  );
  return `<section id="uses"><h2 class="tdc-section-title">${icon('uses')}${site.i18n.t('section.uses')}</h2><p><a href="${escapeUrl(relativeUrl(path, target))}">${text}</a></p></section>`;
}

/**
 * @summary Writes the page of a top-level symbol and its members.
 *
 * @description
 * The page has the kind, the title row (the kind icon, with the type-parameter icon
 * stacked on it for a generic symbol, the name and the badges), then the details of the
 * symbol, the other places that export it, its source place, and its members in groups
 * (constructors, properties, accessors, methods, and the members of an enum or a
 * namespace). The sidebar shows the symbols of the same module and marks this one.
 *
 * @example
 * Example 1: Write a class page
 * ```ts
 * files.set(page.path, symbolPage(site, page));
 * ```
 *
 * @example
 * Example 2: The anchor of a member on the page
 * ```ts
 * // ...PriorityQueue.html#peek
 * ```
 *
 * @param {ISiteContext} site The site.
 * @param {ISymbolPage} page The page.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function symbolPage(site: ISiteContext, page: ISymbolPage): string {
  const { symbol, path } = page;
  const modulePage = site.plan.modules.get(page.module);
  const project = modulePage?.project;
  const t = site.i18n.t;
  const toc: ITocEntry[] = [{ id: 'overview', label: site.i18n.text('section.overview') }];
  const href = (target: ILinkTarget): string | undefined => hrefOf(site, path, target);
  const also = (project?.tree?.canonical[symbol.id]?.alsoExportedFrom ?? []).map((place) => {
    const url = href({ module: place.module });
    const label = t(
      'doc.exportedAs',
      {},
      {
        module: `<code>${escapeHtml(place.module)}</code>`,
        name: `<code>${escapeHtml(place.name)}</code>`,
      },
    );
    return `<li>${url === undefined ? label : `<a href="${escapeUrl(url)}">${label}</a>`}</li>`;
  });
  const typeParameters = symbol.typeParameters ?? [];
  const generic =
    typeParameters.length === 0
      ? ''
      : `&lt;${typeParameters.map((parameter) => escapeHtml(parameter.name)).join(', ')}&gt;`;
  const icons = typeParameters.length === 0 ? [symbol.kind] : [symbol.kind, 'type-parameter'];
  const main = `<article class="tdc-symbol" data-kind="${escapeHtml(symbol.kind)}">
<header class="tdc-symbol-header" id="overview">
<p class="tdc-kind">${t(`kind.${symbol.kind}`)}</p>
${titleHtml(icons, `${escapeHtml(symbol.page.name)}${generic}`, badgesHtml(site, symbol))}
</header>
${detailsHtml(site, path, symbol, true)}
${also.length === 0 ? '' : `<h4 class="tdc-block-title">${t('doc.alsoExportedFrom')}</h4><ul class="tdc-block-list">${also.join('')}</ul>`}
<p class="tdc-source">${t('doc.source', {}, { place: sourceHtml(site, symbol) })}</p>
${hierarchyHtml(site, path, symbol, toc)}
${membersHtml(site, path, symbol, symbol, 2, toc)}
${inheritedHtml(site, path, symbol, toc)}
${usesLinkHtml(site, path, symbol, toc)}
</article>`;
  return layout(site, {
    path,
    title: symbol.page.name,
    ...(project === undefined ? {} : { project }),
    module: page.module,
    symbol: symbol.id,
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      ...(project === undefined
        ? []
        : [{ label: project.info.name, path: site.plan.projectPath(project) }]),
      ...(modulePage === undefined || page.module === project?.info.name
        ? []
        : [{ label: page.module, path: modulePage.path }]),
      { label: symbol.page.name },
    ],
    main,
    toc,
    news: true,
  });
}

/**
 * @summary Writes a section that the reader can fold: an open `<details>` with the title as its summary.
 * @description
 * The sections start open, so the page reads as before and every anchor works. The base
 * script opens a folded section when a link points into it.
 * @param {string} id The id of the section, for "On this page".
 * @param {string} title The HTML of the title, already escaped.
 * @param {string} body The HTML of the content.
 * @returns {string} The HTML.
 */
function accordionHtml(id: string, title: string, body: string): string {
  return `<details class="tdc-accordion" id="${escapeHtml(id)}" open><summary><h2 class="tdc-section-title">${title}</h2></summary>${body}</details>`;
}

/**
 * @summary Writes the page of a module: its overview, the barrels it reaches, and the symbols that it exports, by kind.
 *
 * @description
 * The page of the root entry point of a project is also the project page, so it lists the
 * other entry points of the project too. A project with no root entry point gets a page
 * with only that list. The page of an application lists the modules of its folders.
 *
 * A symbol has one page, in the module that a user imports it from. The other modules that
 * export it, such as the barrel of its folder, list it with a link to that page.
 *
 * @example
 * Example 1: Write a module page
 * ```ts
 * files.set(page.path, modulePage(site, '@fx/lib/collections', page));
 * ```
 *
 * @example
 * Example 2: The page of a project with no root entry point
 * ```ts
 * modulePage(site, '@fx/lib-flat', { path, project, symbols: [], exports: [] });
 * ```
 *
 * @param {ISiteContext} site The site.
 * @param {string} id The module id.
 * @param {IModulePage} page The page.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function modulePage(site: ISiteContext, id: string, page: IModulePage): string {
  const { project, record, path } = page;
  const toc: ITocEntry[] = [];
  const url = (to: string): string => escapeUrl(relativeUrl(path, to));
  const parts: string[] = [];
  const isProjectPage = id === project.info.name;
  const t = site.i18n.t;
  const overview = site.i18n.text('section.overview');
  const moduleDoc = site.i18n.doc(record?.doc, `mod:${id}`);
  if (record?.doc !== undefined) {
    const file =
      record.file === undefined
        ? ''
        : project.info.dir === ''
          ? record.file
          : `${project.info.dir}/${record.file}`;
    const context = renderContext(site, path, file);
    parts.push(
      `<section id="overview"><div class="tdc-summary">${summaryHtml(moduleDoc, context)}</div>${descriptionHtml(moduleDoc, context)}</section>`,
    );
    toc.push({ id: 'overview', label: overview });
  } else if (isProjectPage && project.info.manifest.description !== undefined) {
    parts.push(
      `<section id="overview"><div class="tdc-summary"><p>${escapeHtml(project.info.manifest.description)}</p></div></section>`,
    );
    toc.push({ id: 'overview', label: overview });
  }
  const tree = moduleTree(project);
  const trail = moduleTrail(tree, id);
  const node = trail.at(-1);
  // An application has no entry points: its page lists its modules.
  const hasEntries = (project.tree?.imports ?? []).length > 0;
  const lists: ReadonlyArray<
    readonly [id: string, label: string, nodes: readonly IViewNode[], above: IViewNode | undefined]
  > = [
    [
      'entry-points',
      'section.entryPoints',
      isProjectPage && hasEntries ? tree.filter((entry) => entry.module !== id) : [],
      undefined,
    ],
    [
      'modules',
      'section.modules',
      node === undefined ? (isProjectPage && !hasEntries ? tree : []) : node.children,
      node,
    ],
  ];
  for (const [listId, label, nodes, above] of lists) {
    if (nodes.length > 0) {
      parts.push(
        accordionHtml(
          listId,
          `${icon('modules')}${t(label)}`,
          moduleListHtml(site, path, project, nodes, above),
        ),
      );
      toc.push({ id: listId, label: site.i18n.text(label) });
    }
  }
  for (const [groupId, label, groupIcon, kinds] of EXPORT_GROUPS) {
    const group = page.exports.filter(({ symbol }) => kinds.includes(symbol.kind));
    if (group.length === 0) {
      continue;
    }
    toc.push({ id: groupId, label: site.i18n.text(label) });
    const rows = group.map(({ name: exported, symbol }) => {
      const target = site.plan.symbols.get(symbol.id);
      const name = `${icon(symbol.kind, true)}<code>${escapeHtml(exported)}</code>`;
      const summary = shortSummaryHtml(
        docOf(site, symbol),
        renderContext(site, path, docFileOf(site, symbol)),
      );
      return `<li>${target === undefined ? `<span>${name}</span>` : `<a href="${url(target.path)}">${name}</a>`}${summary}</li>`;
    });
    parts.push(
      accordionHtml(
        groupId,
        `${icon(groupIcon)}${t(label)}`,
        `<ul class="tdc-exports">${rows.join('')}</ul>`,
      ),
    );
  }
  const examples = examplesSection(site, id, path);
  if (examples !== undefined) {
    parts.push(
      accordionHtml('examples', `${icon('examples')}${t('section.examples')}`, examples.html),
    );
    toc.push(examples.toc);
  }
  const title = moduleTitle(project, id);
  // The way from the package to the module. The page of the package is the first step already.
  const steps = trail.flatMap((each, index): ICrumb[] => {
    const at = site.plan.modules.get(each.module)?.path;
    const label =
      index === 0
        ? moduleTitle(project, each.module)
        : moduleLabel(project, each, trail[index - 1]);
    return each.module === project.info.name
      ? []
      : [{ label, ...(at === undefined ? {} : { path: at }) }];
  });
  const kindIcon = isProjectPage
    ? 'package'
    : record?.file?.endsWith('.js') === true
      ? 'module-js'
      : 'module-ts';
  return layout(site, {
    path,
    title,
    project,
    module: id,
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      ...(isProjectPage
        ? [{ label: project.info.name }]
        : [
            { label: project.info.name, path: site.plan.projectPath(project) },
            ...(steps.length === 0 ? [{ label: title }] : steps),
          ]),
    ],
    main: `<article class="tdc-module" data-kind="${escapeHtml(record?.kind ?? 'project')}">
<header class="tdc-module-header"><p class="tdc-kind">${isProjectPage ? t('role.package', { role: project.info.role }) : t(`kind.${record?.kind ?? 'module-ts'}`)}</p>${titleHtml([kindIcon], escapeHtml(title), '')}</header>
${parts.join('\n')}
</article>`,
    toc,
    news: isProjectPage,
  });
}

/**
 * @summary Writes a list of modules, each with a link to its page and the summary of its file overview.
 * @param {ISiteContext} site The site.
 * @param {string} path The path of the page that has the list.
 * @param {IProjectModel} project The project of the modules.
 * @param {readonly IViewNode[]} nodes The nodes of the modules.
 * @param {IViewNode} [above] The node of the page, for the short names of the modules under it.
 * @returns {string} The HTML.
 */
function moduleListHtml(
  site: ISiteContext,
  path: string,
  project: IProjectModel,
  nodes: readonly IViewNode[],
  above?: IViewNode,
): string {
  const items = nodes.map((node) => {
    const target = site.plan.modules.get(node.module);
    const record = project.tree?.modules[node.module];
    const label =
      above === undefined ? moduleTitle(project, node.module) : moduleLabel(project, node, above);
    const name = `${moduleIcon(project, node)}<code>${escapeHtml(label)}</code>`;
    if (target === undefined) {
      // A folder of an application: the modules under it are one level down.
      const inner = moduleListHtml(site, path, project, node.children, node);
      return `<li><span>${name}</span>${inner}</li>`;
    }
    const file = `${project.info.dir === '' ? '' : `${project.info.dir}/`}${record?.file ?? ''}`;
    const summary = shortSummaryHtml(
      site.i18n.doc(record?.doc, `mod:${node.module}`),
      renderContext(site, path, file),
    );
    return `<li><a href="${escapeUrl(relativeUrl(path, target.path))}">${name}</a>${summary}</li>`;
  });
  return `<ul class="tdc-exports">${items.join('')}</ul>`;
}

/**
 * @summary Writes the guide page: how to start a local server, for all features (section 9.5).
 * @description The page works from disk too, because the limited-mode banner links to it.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML document.
 * @public
 */
export function guidePage(site: ISiteContext): string {
  const t = site.i18n.t;
  const run = (command: string): string =>
    t('guide.run', {}, { command: `<code>${command}</code>` });
  return layout(site, {
    path: site.plan.guide,
    title: site.i18n.text('guide.title'),
    crumbs: [
      { label: site.i18n.text('nav.overview'), path: site.plan.overview },
      { label: site.i18n.text('guide.crumb') },
    ],
    main: `<article class="tdc-guide" id="guide">
${titleHtml(['info'], t('guide.title'), '', false)}
<p>${t('guide.intro')}</p>
<p>${t('guide.serve')}</p>
<ol class="tdc-list">
<li>${run('npx tsdocurator serve .')}</li>
<li>${t('guide.vite', {}, { command: '<code>npx vite .</code>' })}</li>
<li>${run('npx http-server .')}</li>
<li>${run('python -m http.server')}</li>
<li>${t('guide.vscode')}</li>
</ol>
<p>${t('guide.then', {}, { url: '<code>http://localhost:4173</code>' })}</p>
</article>`,
    toc: [],
  });
}
