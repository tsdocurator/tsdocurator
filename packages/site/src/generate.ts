/**
 * @fileoverview
 * @summary Makes every file of the static site from the linked model, in memory.
 * @description
 * {@linkcode generateSite} plans the pages, writes each page with the templates, adds the
 * sidebar data of each project, the design system of `@tsdocurator/theme` and the base
 * script, and returns all files in a map. It does not write to disk, so tests and other
 * tools can read the result. `writeSite` writes the map to a folder.
 *
 * ```text
 *   <out>/<version>/assets/css/site.css             the theme: tokens, icons, components
 *   <out>/<version>/assets/js/theme.js, base.js     theme before paint, base layer
 *   <out>/<version>/assets/icons/<name>.svg, map.json   the icons (P-029)
 *   <out>/<version>/data/nav/<project>.js           the module tree of the sidebar
 *   <out>/<version>/data/version.json, pages.js     the record of the version, and its pages
 *   <out>/<version>/<locale>/index.html             overview
 *   <out>/<version>/<locale>/guide/local-server.html
 *   <out>/<version>/<locale>/api/<module>/...       module and symbol pages
 *   <out>/latest/...                                redirects to the newest release
 *   <out>/index.html, versions.html                 the root pages
 *   <out>/versions.js, versions.json                the list of the versions, written last
 * ```
 *
 * With `signIn`, the model gives two sets of files: the public site, and the protected part for
 * the content server (`protected.ts`).
 *
 * Each version folder has everything that its pages need, so a new build changes nothing in
 * an old version.
 *
 * @example
 * Make the site and count its files
 * ```ts
 * const site = generateSite(model, { version: '1.0.0' });
 * site.files.size;
 * ```
 * @author MathAid
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import type {
  IDocModel,
  ILinkedReference,
  ILinkTarget,
  IProjectModel,
  IViewNode,
} from '@tsdocurator/core/model';

import { sandboxScripts } from '@tsdocurator/runner-protocol';
import { buildTheme, type IThemeOptions } from '@tsdocurator/theme';
import { folderEntries } from '@tsdocurator/workspace';

import {
  docOf,
  guidePage,
  modulePage,
  navFileOf,
  NOT_FOUND,
  notFoundPage,
  symbolPage,
  type ILandingOptions,
  type ISiteContext,
} from './pages.ts';
import { planBrand, type IBrandOptions } from './brand.ts';
import { deprecatedPage, indexPage, treePage, usePage } from './javadoc-pages.ts';
import { builtInMessages, createTranslator, type ICatalog, type ITranslator } from './i18n.ts';
import { overviewPage } from './landing.ts';
import { moduleLabel, moduleTitle, moduleTree } from './module-tree.ts';
import type { INewsItem } from './news.ts';
import { HTML_WRITER, RECORD_WRITER, type IPageWriter } from './page-writer.ts';
import { isPrivate, planSite, type ISitePlan } from './plan.ts';
import { PLAYGROUND_SCRIPTS, planPlayground, type IPlaygroundOptions } from './playground.ts';
import { protection, publicModel } from './protected.ts';
import { findRelations } from './relations.ts';
import { summaryText } from './render-doc.ts';
import { resourceIndexPage, resourcePage } from './resource-pages.ts';
import { searchIndexScript } from './search.ts';
import { HANDLERS_FILE, lockAddresses, lockedPage, type ISignInOptions } from './sign-in.ts';
import { vendorFiles } from './vendor.ts';
import { visibleModel, type TVisibility } from './visibility.ts';
import type { IRelease } from './releases.ts';
import { rootPages } from './version-pages.ts';
import {
  latestFiles,
  latestOf,
  movedFiles,
  movedPages,
  packPages,
  versionFolder,
  versionKind,
  versionList,
  type IVersionRecord,
} from './versions.ts';

/**
 * @summary The options of {@linkcode generateSite}.
 * @public
 */
export interface IGenerateOptions {
  /** The version of the documented code, for example `1.0.0`. It is the version folder too, when there is no channel. Default: `current`. */
  readonly version?: string;
  /** The channel, such as `canary` or `next`: one version folder that each build of the channel replaces. Default: none. */
  readonly channel?: string;
  /** The date of the version, `YYYY-MM-DD`, for the list of the versions. Default: no date. */
  readonly date?: string;
  /** The versions that the output folder has already, from `readVersions`. A record of the folder of this build gives the pages that moved. Default: none. */
  readonly versions?: readonly IVersionRecord[];
  /** The versions of the protected folder, from `readVersions`, for a site with sign-in. Default: none. */
  readonly protectedVersions?: readonly IVersionRecord[];
  /** The past releases that the output folder knows, from `readReleases`. Default: none, and the site has no page of the releases. */
  readonly releases?: readonly IRelease[];
  /** The source locale: the language of the code and the comments, and the first locale of the site. Default: `en`. */
  readonly locale?: string;
  /** The other locales of the site, such as `['fr', 'ar']`. Each gets its own folder of pages. Default: none. */
  readonly targets?: readonly string[];
  /** The translation catalogs of the project, by target locale (P-019). */
  readonly catalogs?: Readonly<Record<string, ICatalog>>;
  /** The title of the site. Default: "Documentation" in the language of each locale. */
  readonly title?: string;
  /** The text of the footer. Default: "Made with tsdocurator." in the language of each locale. */
  readonly footer?: string;
  /** The design-system options: tokens, fonts, icons and extra CSS. Default: the theme of the deck. */
  readonly theme?: IThemeOptions;
  /** The links of the header, such as a store or a blog. Default: none. */
  readonly headerLinks?: readonly IHeaderLink[];
  /** The social links of the floating pill. Default: none. */
  readonly social?: ISocialLinks;
  /** The news feed: its address, for the enhanced layer, and the entries that the build loaded with `loadNews`. Default: no news. */
  readonly news?: INewsOptions;
  /** The runner server that runs the examples. Default: none, and the examples are source code only. */
  readonly playground?: IPlaygroundOptions;
  /** The options of the landing page. Default: the README of the root and the table of the packages. */
  readonly landing?: ILandingOptions;
  /** `public`: only what a user of a library can import, with no `@internal` symbol. `all`: also the symbols that only the package uses. Default: `all`. */
  readonly visibility?: TVisibility;
  /** The logo and the favicon. Default: the first letter of the title, and no favicon. */
  readonly brand?: IBrandOptions;
  /** The repository that the places in the source link to. Default: none, and the pages show the path of the file. */
  readonly source?: ISourceOptions;
  /** The sign-in and the protected files. Default: none, and every page is public. */
  readonly signIn?: ISignInOptions;
  /** `html`: the documents of a static site. `records`: the JSON pages of a framework project (section 18 of the architecture). Default: `html`. */
  readonly output?: 'html' | 'records';
}

/**
 * @summary The repository that the site links to, for each place in the source.
 * @public
 */
export interface ISourceOptions {
  /** The web address of a line, with `{file}`, and also `{line}` and `{commit}`, such as `https://github.com/owner/name/blob/{commit}/{file}#L{line}`. */
  readonly url: string;
  /** The hash of the commit, for `{commit}`. */
  readonly commit?: string;
}

/**
 * @summary Makes the function that returns the web address of a line in the source.
 * @param {ISourceOptions} source The address, with its placeholders.
 * @returns {(file: string, line: number) => string} The function.
 */
function sourceUrlOf({
  url,
  commit = 'HEAD',
}: ISourceOptions): (file: string, line: number) => string {
  return (file, line) => {
    const values: Readonly<Record<string, string>> = {
      // A folder can have a name such as "[id]" or "a#b".
      file: file.split('/').map(encodeURIComponent).join('/'),
      line: String(line),
      commit,
    };
    return url.replace(/\{(file|line|commit)\}/g, (_all, name: string) => values[name] as string);
  };
}

/**
 * @summary Returns the writer of the pages for the options of a site.
 * @param {IGenerateOptions} options The options.
 * @returns {IPageWriter} The writer.
 */
function writerOf(options: IGenerateOptions): IPageWriter {
  return options.output === 'records' ? RECORD_WRITER : HTML_WRITER;
}

/**
 * @summary The files that only a signed-in reader gets, for the content server (M10.3).
 * @public
 */
export interface IProtectedPart {
  /** The content of every file, by its path on the content server. */
  readonly files: ReadonlyMap<string, string>;
  /** The files to copy as they are: by path on the content server, the path in the workspace. */
  readonly copies: ReadonlyMap<string, string>;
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
  /** The plan of the pages of the source locale. */
  readonly plan: ISitePlan;
  /** The plans of the pages, by locale, the source first. */
  readonly plans: ReadonlyMap<string, ISitePlan>;
  /** The version folder of the site: the version, or its channel. */
  readonly folder: string;
  /** The content of every file, by its path in the output folder, with `/` separators. The list of the versions is last. */
  readonly files: ReadonlyMap<string, string>;
  /** The files to copy as they are, such as the images of the resources: by output path, the path in the workspace. The logo and the favicon have the path of the options. */
  readonly copies: ReadonlyMap<string, string>;
  /** The files of the protected folder, for a site with sign-in. They must never be on the public web server. */
  readonly protectedPart?: IProtectedPart;
  /** The warnings for the user, for example the notice of the default icons (R-25). */
  readonly warnings: readonly string[];
}

/**
 * @summary One node of the sidebar data of a project.
 */
interface INavNode {
  /** The text of the node. */
  readonly label: string;
  /** The path of the page of the node, relative to the locale folder, so every locale shares the data. */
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
  return folderEntries(folder).flatMap((entry): Array<[string, string]> => {
    const path = join(folder, entry.name);
    return entry.isDirectory()
      ? readTree(path, base)
      : [[relative(base, path).split('\\').join('/'), readFileSync(path, 'utf8')]];
  });
}

/**
 * @summary Makes the sidebar data of a project from its module tree.
 * @param {ISitePlan} plan The plan.
 * @param {IProjectModel} project The project.
 * @param {readonly IViewNode[]} nodes The nodes of the tree.
 * @param {IViewNode} [above] The node above them. Not there for the nodes at the top.
 * @returns {INavNode[]} The sidebar nodes.
 */
function navNodes(
  plan: ISitePlan,
  project: IProjectModel,
  nodes: readonly IViewNode[],
  above?: IViewNode,
): INavNode[] {
  const local = (path: string): string => path.slice(plan.prefix.length + 1);
  return nodes.map((node) => {
    const page = plan.modules.get(node.module);
    const symbols = (page?.symbols ?? []).flatMap((symbol): INavNode[] => {
      const path = plan.symbols.get(symbol.id)?.path;
      return path === undefined ? [] : [{ label: symbol.page.name, path: local(path) }];
    });
    const children = [...navNodes(plan, project, node.children, node), ...symbols];
    return {
      label:
        above === undefined ? moduleTitle(project, node.module) : moduleLabel(project, node, above),
      ...(page === undefined ? {} : { path: local(page.path) }),
      ...(children.length === 0 ? {} : { children }),
    };
  });
}

/**
 * @summary Makes the classic script that registers the sidebar data of a project.
 * @description
 * The script works from `file://` too, because it does not use `fetch`. It adds the data
 * to `window.__TDC__.nav`, and the base script reads it there.
 * @param {string} name The name of the project.
 * @param {readonly INavNode[]} nodes The sidebar nodes.
 * @returns {string} The script.
 */
function navScript(name: string, nodes: readonly INavNode[]): string {
  // `<` is escaped, so a label cannot close a script element when a page inlines the data.
  const json = JSON.stringify(nodes).replace(/</g, '\\u003c');
  return `(window.__TDC__ = window.__TDC__ || {}).nav = window.__TDC__.nav || {};\nwindow.__TDC__.nav[${JSON.stringify(name)}] = ${json};\n`;
}

/**
 * @summary Makes the classic script with the hover-card data of every symbol and member that has a page.
 *
 * @description
 * The script adds `globalThis.__TDC__.cards` for one locale: by output path (with the anchor of a member),
 * the kind, the name, the place and the plain-text summary. The base script loads it the
 * first time the reader points at a link, so pages that need no card do not load it. It is
 * a classic script, so it works from `file://` too.
 *
 * @param {ISiteContext} site The site of one locale: its model, plan and translations.
 * @returns {string} The script.
 */
function cardsScript(site: ISiteContext): string {
  const { model, plan } = site;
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
    cards[path] = [symbol.kind, name, symbol.page.module, summaryText(docOf(site, symbol))];
  }
  // `<` is escaped, so a summary cannot close a script element when a page inlines the data.
  const json = JSON.stringify(cards).replace(/</g, '\\u003c');
  // globalThis, not window: the search worker loads the cards too.
  return `(globalThis.__TDC__ = globalThis.__TDC__ || {}).cards = ${json};\n`;
}

/**
 * @summary The UI messages that the scripts of a page show, which the build sends as compiled ICU.
 * @type {readonly string[]}
 */
const RUNTIME_MESSAGES: readonly string[] = [
  'notice.close',
  'version.all',
  'version.channels',
  'version.is.channel',
  'version.is.prerelease',
  'version.is.release',
  'version.missing',
  'version.newest',
  'version.open',
  'version.openNearest',
  'version.prereleases',
  'version.releases',
  'since.count',
  'notice.file',
  'notice.fileLink',
  'nav.showUnder',
  'nav.modules',
  'search.results',
  'card.place',
  ...[
    'package',
    'module-ts',
    'module-js',
    'directory',
    'namespace',
    'class',
    'interface',
    'type-alias',
    'enum',
    'enum-member',
    'function',
    'method',
    'generator',
    'constructor',
    'accessor',
    'field',
    'parameter',
    'variable',
    'type-parameter',
    'decorator',
    'keyword',
    'array',
    'object',
    'union',
    'page',
    'resource',
    'section',
    'example',
  ].map((kind) => `kind.${kind}`),
];

/**
 * @summary The UI messages of the playground, only for a site with a runner server.
 * @type {readonly string[]}
 */
const PLAYGROUND_MESSAGES: readonly string[] = Object.keys(builtInMessages('en') ?? {}).filter(
  (key) => key.startsWith('playground.'),
);

/**
 * @summary The UI messages of the sign-in, only for a site with protected files.
 * @type {readonly string[]}
 */
const SIGN_IN_MESSAGES: readonly string[] = Object.keys(builtInMessages('en') ?? {}).filter((key) =>
  key.startsWith('signIn.'),
);

/**
 * @summary Makes the classic script with the compiled UI messages that the scripts of a page show.
 * @description
 * The messages are compiled ICU (plain JSON), so the base script formats them with a small
 * renderer, also from `file://` where WebKrnl does not run.
 * @param {ITranslator} i18n The translations of the locale.
 * @param {readonly string[]} keys The keys of the messages.
 * @returns {string} The script.
 */
function messagesScript(i18n: ITranslator, keys: readonly string[]): string {
  const json = JSON.stringify({
    locale: i18n.locale,
    messages: i18n.compiled(keys),
  }).replace(/</g, '\\u003c');
  return `(globalThis.__TDC__ = globalThis.__TDC__ || {}).i18n = ${json};\n`;
}

/**
 * @summary The size of a search index, in characters, above which the search runs in a worker.
 * @description
 * A worker keeps a slow query from blocking typing, but each query then waits for a message
 * in both directions. On the M6 check (a phone with the CPU 4× slower), the worker made the
 * WebKrnl search (an index of 130 KB) about 1.6 times slower. So only a large index, whose
 * queries cost more than the messages, uses the worker.
 * @type {number}
 */
const SEARCH_WORKER_SIZE = 1_000_000;

/**
 * @summary The Google Fonts families of the scripts that the faces of the deck do not cover (R-28), by language.
 * @type {Readonly<Record<string, string>>}
 */
const SCRIPT_FONTS: Readonly<Record<string, string>> = {
  /** Arabic script. */
  ar: 'Noto+Sans+Arabic:wght@400;500;700&family=Noto+Naskh+Arabic:wght@400;700',
  /** Arabic script. */
  fa: 'Noto+Sans+Arabic:wght@400;500;700&family=Noto+Naskh+Arabic:wght@400;700',
  /** Arabic script. */
  ur: 'Noto+Sans+Arabic:wght@400;500;700&family=Noto+Naskh+Arabic:wght@400;700',
  /** Hebrew script. */
  he: 'Noto+Sans+Hebrew:wght@400;500;700',
  /** Japanese. */
  ja: 'Noto+Sans+JP:wght@400;500;700',
  /** Simplified Chinese. */
  zh: 'Noto+Sans+SC:wght@400;500;700',
  /** Korean. */
  ko: 'Noto+Sans+KR:wght@400;500;700',
  /** Thai. */
  th: 'Noto+Sans+Thai:wght@400;500;700',
  /** Devanagari. */
  hi: 'Noto+Sans+Devanagari:wght@400;500;700',
  /** Cyrillic. */
  ru: 'Noto+Sans:wght@400;500;700',
  /** Cyrillic. */
  uk: 'Noto+Sans:wght@400;500;700',
  /** Greek. */
  el: 'Noto+Sans:wght@400;500;700',
};

/**
 * @summary Adds the font of the script of a locale to the Google Fonts style sheet, when the site uses Google Fonts.
 * @param {string | undefined} href The font style sheet of the theme.
 * @param {string} locale The locale.
 * @returns {string | undefined} The style sheet for the locale.
 */
function localeFonts(href: string | undefined, locale: string): string | undefined {
  const family = SCRIPT_FONTS[locale.split('-')[0]?.toLowerCase() ?? ''];
  if (
    href === undefined ||
    family === undefined ||
    !href.startsWith('https://fonts.googleapis.com/css2?')
  ) {
    return href;
  }
  return href.replace('&display=swap', `&family=${family}&display=swap`);
}

/**
 * @summary Makes a classic script that sets a value of `globalThis.__TDC__`.
 * @param {string} name The name of the value.
 * @param {unknown} value The value, as JSON.
 * @returns {string} The script.
 */
function dataScript(name: string, value: unknown): string {
  return `(globalThis.__TDC__ = globalThis.__TDC__ || {}).${name} = ${JSON.stringify(value).replace(/</g, '\\u003c')};\n`;
}

/**
 * @summary Hashes the files that the pages load: the scripts, the styles, the icons and the data.
 * @param {ReadonlyMap<string, string>} files The files.
 * @returns {string} The first 8 hexadecimal digits of the SHA-256.
 */
function buildHash(files: ReadonlyMap<string, string>): string {
  const hash = createHash('sha256');
  for (const [path, content] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    hash.update(`${path}\0${content}\0`);
  }
  return hash.digest('hex').slice(0, 8);
}

/**
 * @summary Makes the files of the root that every version shares.
 * @param {readonly IVersionRecord[]} records The versions of the site, with their public pages.
 * @param {readonly IVersionRecord[]} whole The versions of the site, with every page: a redirect of `latest` leads to a protected page too.
 * @param {IVersionRecord} assets The version whose styles the root pages use.
 * @param {IGenerateOptions} options The title, the footer and the releases.
 * @param {string | undefined} fontsHref The font style sheet of the theme.
 * @returns {Map<string, string>} The files. The list of the versions is last.
 */
function rootFiles(
  records: readonly IVersionRecord[],
  whole: readonly IVersionRecord[],
  assets: IVersionRecord,
  options: IGenerateOptions,
  fontsHref: string | undefined,
): Map<string, string> {
  const list = versionList(records);
  // The notes of the releases are content too, so a site that is all protected does not have them.
  const isClosed = options.signIn !== undefined && protection(options.signIn.protect).everything;
  const writer = writerOf(options);
  const pages = [
    ...latestFiles(whole, writer.redirect),
    ...rootPages({
      writer,
      list,
      assets,
      ...(options.releases === undefined || isClosed ? {} : { releases: options.releases }),
      ...(options.title === undefined ? {} : { title: options.title }),
      footer: options.footer,
      fontsHref: (locale) => localeFonts(fontsHref, locale),
    }),
  ];
  return new Map([
    ...pages.map(([path, content]) => [writer.file(path), content] as const),
    // The list is last: until then, the pages show the versions of the build before (R-18).
    ['versions.js', dataScript('versions', list)] as const,
    ['versions.json', `${JSON.stringify(list, null, 2)}\n`] as const,
  ]);
}

/**
 * @summary Makes the files of the root again, with no model: the redirects of `latest`, the pages of the versions and the releases, and the list.
 *
 * @description
 * `tsdocurator releases build` uses it after new facts from npm or GitHub, when no version is
 * built. The root pages use the styles of the newest version.
 *
 * @example
 * Example 1: Show new release notes
 * ```ts
 * const options = { versions: readVersions(out), releases: readReleases(out) };
 * writeSite(refreshRoot(options), out);
 * ```
 *
 * @example
 * Example 2: A site with no version has no root
 * ```ts
 * refreshRoot({ versions: [] }).size; // 0
 * ```
 *
 * @param {IGenerateOptions} options The versions, the releases, the title, the footer and the theme.
 * @returns {Map<string, string>} The files, by output path. Empty for a site with no version.
 *
 * @public
 */
export function refreshRoot(options: IGenerateOptions): Map<string, string> {
  const records = options.versions ?? [];
  const latest = latestOf(records);
  return latest === undefined
    ? new Map()
    : rootFiles(
        records,
        wholeRecords(records, options),
        latest,
        options,
        buildTheme(options.theme).fontsHref,
      );
}

/**
 * @summary Returns the versions with every page: the record of the protected folder wins over the public one.
 * @param {readonly IVersionRecord[]} records The versions, with their public pages.
 * @param {IGenerateOptions} options The versions of the protected folder.
 * @returns {IVersionRecord[]} The versions.
 */
function wholeRecords(
  records: readonly IVersionRecord[],
  options: IGenerateOptions,
): IVersionRecord[] {
  const whole = new Map((options.protectedVersions ?? []).map((each) => [each.folder, each]));
  return records.map((record) => whole.get(record.folder) ?? record);
}

/**
 * @summary What every part of a version shares.
 */
interface IVersionBase {
  /** The options of the site. */
  readonly options: IGenerateOptions;
  /** The version of the documented code. */
  readonly version: string;
  /** The version folder. */
  readonly folder: string;
  /** The locales, the source first. */
  readonly locales: readonly string[];
  /** The theme. */
  readonly theme: ReturnType<typeof buildTheme>;
  /** The playground, when the config has a runner server. */
  readonly playground?: ReturnType<typeof planPlayground>;
  /** The logo and the favicon, when the site has them. */
  readonly brand?: ReturnType<typeof planBrand>;
}

/**
 * @summary The pages of a model that are not made yet, and their data files.
 */
interface IVersionPart {
  /** The context of each locale. It has no hash of the build yet. */
  readonly contexts: readonly ISiteContext[];
  /** The plans, by locale. */
  readonly plans: ReadonlyMap<string, ISitePlan>;
  /** The data files: the cards, the search indexes and the module trees. */
  readonly data: ReadonlyMap<string, string>;
}

/**
 * @summary Makes the scripts, the styles and the icons that every page of a version loads. They are always public.
 * @param {IVersionBase} base The version.
 * @returns {Map<string, string>} The files.
 */
function assetFiles({ options, folder, theme, playground }: IVersionBase): Map<string, string> {
  const files = new Map<string, string>();
  for (const [path, content] of theme.files) {
    files.set(`${folder}/${path}`, content);
  }
  if (playground !== undefined) {
    for (const [name, content] of sandboxScripts()) {
      files.set(`${folder}/assets/js/${name}`, content);
    }
  }
  const { signIn } = options;
  for (const [path, content] of vendorFiles({
    playground: playground !== undefined,
    signIn: signIn !== undefined,
  })) {
    files.set(`${folder}/${path}`, content);
  }
  // The type declarations of the shared scripts are for the build, not for the site.
  for (const [path, content] of readTree(ASSETS, ASSETS).filter(
    ([each]) =>
      !each.endsWith('.d.ts') &&
      (playground !== undefined || !PLAYGROUND_SCRIPTS.has(each)) &&
      (signIn !== undefined || each !== 'js/sign-in.js'),
  )) {
    files.set(`${folder}/assets/${path}`, content);
  }
  if (signIn !== undefined) {
    files.set(`${folder}/${HANDLERS_FILE}`, signIn.handlers);
    files.set(
      `${folder}/data/sign-in.js`,
      dataScript('signIn', { content: signIn.content, form: signIn.form ?? 'none' }),
    );
  }
  return files;
}

/**
 * @summary Plans the pages of a model, and makes their data files.
 * @param {IDocModel} model The model, or its public part.
 * @param {IVersionBase} base The version.
 * @param {ReadonlyMap<string, ISitePlan>} [whole] The plans of the whole model, for the plans of its public part.
 * @returns {IVersionPart} The contexts and the data.
 */
function planPart(
  model: IDocModel,
  { options, version, folder, locales, theme, playground, brand }: IVersionBase,
  whole?: ReadonlyMap<string, ISitePlan>,
): IVersionPart {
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

  const source = locales[0] as string;
  const data = new Map<string, string>();
  const plans = new Map<string, ISitePlan>();
  const contexts: ISiteContext[] = [];
  for (const locale of locales) {
    const like = whole?.get(locale);
    const plan = planSite(model, {
      version: folder,
      locale,
      ...(like === undefined ? {} : { whole: like }),
    });
    const catalog = options.catalogs?.[locale];
    const i18n = createTranslator({
      locale,
      source,
      ...(catalog === undefined ? {} : { catalog }),
    });
    plans.set(locale, plan);
    const fontsHref = localeFonts(theme.fontsHref, locale);
    const context: ISiteContext = {
      model,
      plan,
      version,
      // The hash of the data comes after the data.
      build: '',
      title: options.title ?? i18n.text('site.defaultTitle'),
      locale,
      i18n,
      locales,
      linkAt: (file, at) => links.get(`${file}\0${at}`),
      ...(fontsHref === undefined ? {} : { fontsHref }),
      iconNotice: theme.iconNotice,
      footer: options.footer ?? i18n.text('site.footer'),
      relations: findRelations(model, plan),
      accents: theme.accents,
      headerLinks: options.headerLinks ?? [],
      social: options.social ?? {},
      ...(options.news === undefined ? {} : { news: options.news }),
      ...(playground === undefined ? {} : { playground }),
      ...(options.landing === undefined ? {} : { landing: options.landing }),
      ...(brand === undefined ? {} : { brand: brand.record }),
      ...(options.source === undefined ? {} : { sourceUrl: sourceUrlOf(options.source) }),
      ...(options.signIn === undefined ? {} : { signIn: { data: `${folder}/data/sign-in.js` } }),
      writer: writerOf(options),
    };
    const searchScript = searchIndexScript(context);
    contexts.push({ ...context, searchWorker: searchScript.length > SEARCH_WORKER_SIZE });
    data.set(`${folder}/data/cards/${locale}.js`, cardsScript(context));
    data.set(`${folder}/data/search/${locale}.js`, searchScript);
  }
  const sourcePlan = plans.get(source) as ISitePlan;
  for (const project of model.projects.filter((each) => each.status === 'documented')) {
    data.set(
      `${folder}/data/nav/${navFileOf(project)}`,
      navScript(project.info.name, navNodes(sourcePlan, project, moduleTree(project))),
    );
  }
  return { contexts, plans, data };
}

/**
 * @summary Makes the pages of a part of the site.
 * @param {readonly ISiteContext[]} contexts The context of each locale.
 * @returns {Map<string, string>} The HTML documents, by output path.
 */
function pageFiles(contexts: readonly ISiteContext[]): Map<string, string> {
  const files = new Map<string, string>();
  for (const site of contexts) {
    const { plan } = site;
    files.set(plan.overview, overviewPage(site));
    files.set(plan.guide, guidePage(site));
    for (const [id, page] of plan.modules) {
      files.set(page.path, modulePage(site, id, page));
    }
    for (const page of plan.symbols.values()) {
      files.set(page.path, symbolPage(site, page));
    }
    for (const page of plan.resources.values()) {
      files.set(page.path, resourcePage(site, page));
    }
    if (plan.resourceIndex !== undefined) {
      files.set(plan.resourceIndex, resourceIndexPage(site));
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
  }
  return files;
}

/**
 * @summary Makes the public pages of a site with sign-in, and finds the pages that only the content server has.
 * @param {ReadonlyMap<string, string>} complete The pages of the whole model.
 * @param {ReadonlyMap<string, string>} open The pages of the public model.
 * @param {readonly ISiteContext[]} contexts The contexts of the public model.
 * @param {readonly string[]} needToken The other files that only the content server has.
 * @param {IPageWriter} writer The writer of the pages.
 * @returns {[pages: Map<string, string>, locked: Map<string, string>]} The public pages, and the pages of the protected folder.
 */
function splitPages(
  complete: ReadonlyMap<string, string>,
  open: ReadonlyMap<string, string>,
  contexts: readonly ISiteContext[],
  needToken: readonly string[],
  writer: IPageWriter,
): [pages: Map<string, string>, locked: Map<string, string>] {
  const pages = new Map(open);
  const locked = new Map<string, string>();
  const withToken = new Set(needToken);
  for (const [path, content] of complete) {
    const html = writer.lock(content, {
      html: lockAddresses(path, needToken),
      isLocked: (file) => withToken.has(file),
    });
    const shown = open.get(path);
    if (html === shown) {
      continue;
    }
    locked.set(path, html);
    const site = contexts.find((each) => path.startsWith(`${each.plan.prefix}/`)) as ISiteContext;
    // A public page that has more for a signed-in reader, such as a protected package in its lists.
    pages.set(
      path,
      shown === undefined ? lockedPage(site, path) : writer.mark(shown, 'data-has-more'),
    );
  }
  return [pages, locked];
}

/**
 * @summary Makes every file of the static site from the linked model.
 *
 * @description
 * The function plans the pages with `planSite`, then writes the overview, the guide, one
 * page for each planned module and symbol, the sidebar data of each documented project,
 * the static assets, and the files of the root for this version and `options.versions`.
 * Links in comments use the resolved references of the model, so the function does not
 * resolve anything again.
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
  const visible = visibleModel(model, options.visibility ?? 'all');
  const version = options.version ?? 'current';
  const folder = versionFolder(options.channel ?? version);
  const source = options.locale ?? 'en';
  const locales = [source, ...(options.targets ?? []).filter((locale) => locale !== source)];
  const theme = buildTheme(options.theme);
  const playground =
    options.playground === undefined ? undefined : planPlayground(options.playground, folder);
  const brand = planBrand(options.brand);
  const base: IVersionBase = {
    options,
    version,
    folder,
    locales,
    theme,
    ...(playground === undefined ? {} : { playground }),
    ...(brand === undefined ? {} : { brand }),
  };
  const whole = planPart(visible, base);
  const sourcePlan = whole.plans.get(source) as ISitePlan;
  const guard = options.signIn === undefined ? undefined : protection(options.signIn.protect);
  const openModel = guard === undefined ? visible : publicModel(visible, guard.covers);
  const open = guard === undefined ? whole : planPart(openModel, base, whole.plans);

  const writer = writerOf(options);
  // The manifests of the examples. They are public, unless the whole site is protected.
  const manifests = new Map(
    (playground?.environments ?? []).map((environment) => [environment.path, environment.text]),
  );
  const isClosed = guard?.everything === true;
  const files = new Map<string, string>([
    ...(isClosed ? [] : manifests),
    ...assetFiles(base),
    ...open.data,
  ]);
  for (const { locale, i18n } of whole.contexts) {
    files.set(
      `${folder}/data/i18n/${locale}.js`,
      messagesScript(i18n, [
        ...RUNTIME_MESSAGES,
        ...(playground === undefined ? [] : PLAYGROUND_MESSAGES),
        ...(options.signIn === undefined ? [] : SIGN_IN_MESSAGES),
      ]),
    );
  }

  // The assets of the resources: one copy for every locale, in the version folder.
  const copiesOf = (assets: readonly string[]): Map<string, string> =>
    new Map(assets.map((asset) => [sourcePlan.assetPath(asset), asset]));
  const copies = copiesOf(openModel.assets ?? []);
  // Every page has the logo, so it is public, also when each page needs a sign-in.
  const images = [...(brand?.sources ?? [])].map(
    ([path, image]) => [`${folder}/${path}`, image] as const,
  );
  images.forEach(([path, image]) => copies.set(path, image.file));

  // The pages name the hash in the addresses of these files, so a browser never uses a file
  // of an earlier build of the same folder (R-18).
  const build = buildHash(
    new Map([
      ...files,
      ...images.map(([path, image]) => [path, image.hash] as const),
      ...(guard === undefined
        ? []
        : [...whole.data].map(([path, text]) => [`~${path}`, text] as const)),
    ]),
  );
  const pagesOf = (part: IVersionPart): Map<string, string> =>
    pageFiles(part.contexts.map((context) => ({ ...context, build })));
  const complete = pagesOf(whole);
  let pages = complete;
  // The pages with their real content: the list of the pages does not name the protected ones.
  let named: Iterable<string> = complete.keys();
  const locked = new Map<string, string>();
  const lockedCopies = new Map<string, string>();
  if (guard !== undefined) {
    const guides = new Set([...open.plans.values()].map((plan) => plan.guide));
    const shown = new Map([...pagesOf(open)].filter(([path]) => !isClosed || guides.has(path)));
    named = shown.keys();
    for (const [path, content] of [...whole.data, ...(isClosed ? manifests : [])]) {
      // The scripts always ask the content server for the cards and the search index.
      if (files.get(path) !== content || !path.startsWith(`${folder}/data/nav/`)) {
        locked.set(path, content);
      }
    }
    for (const [path, asset] of copiesOf(visible.assets ?? [])) {
      if (!copies.has(path)) {
        lockedCopies.set(path, asset);
      }
    }
    const [publicPages, lockedPages] = splitPages(
      complete,
      shown,
      open.contexts.map((context) => ({ ...context, build })),
      [...locked.keys(), ...lockedCopies.keys()],
      writer,
    );
    pages = publicPages;
    lockedPages.forEach((html, path) => locked.set(writer.file(path), html));
  }
  pages.forEach((html, path) => files.set(writer.file(path), html));
  if (writer.hasNotFound) {
    for (const context of whole.contexts) {
      files.set(
        writer.file(`${context.plan.prefix}/${NOT_FOUND}`),
        notFoundPage({ ...context, build }),
      );
    }
  }

  const prefix = `${sourcePlan.prefix}/`;
  const listOf = (paths: Iterable<string>): IVersionRecord['pages'] =>
    packPages(
      [...paths].filter((path) => path.startsWith(prefix)).map((path) => path.slice(prefix.length)),
    );
  const others = options.versions ?? [];
  const every = listOf(complete.keys());
  const recordOf = (
    list: IVersionRecord['pages'],
    before: readonly IVersionRecord[],
  ): IVersionRecord => ({
    format: 1,
    folder,
    version,
    kind: options.channel === undefined ? versionKind(version) : 'channel',
    ...(options.date === undefined ? {} : { date: options.date }),
    locales,
    build,
    pages: list,
    // A page that is protected now is still there, so it did not move.
    moved: movedPages(
      before.find((each) => each.folder === folder),
      every,
    ),
    ...(brand === undefined ? {} : { brand: brand.record }),
  });
  const record = recordOf(listOf(named), others);
  const wholeRecord = guard === undefined ? record : recordOf(every, wholeRecords(others, options));
  const recordFiles = (each: IVersionRecord): Array<readonly [string, string]> => [
    [`${folder}/data/version.json`, `${JSON.stringify(each)}\n`],
    [
      `${folder}/data/pages.js`,
      `${dataScript('pages', {}).replace('= {};', '= __TDC__.pages || {};')}__TDC__.pages[${JSON.stringify(folder)}] = ${JSON.stringify({ format: 1, pages: each.pages })};\n`,
    ],
  ];
  const records = [record, ...others.filter((each) => each.folder !== folder)];
  for (const [path, content] of [
    ...recordFiles(record),
    ...[...movedFiles(wholeRecord, writer.redirect)].map(
      ([path, content]) => [writer.file(path), content] as const,
    ),
    ...rootFiles(
      records,
      [wholeRecord, ...wholeRecords(records.slice(1), options)],
      record,
      options,
      theme.fontsHref,
    ),
  ]) {
    files.set(path, content);
  }
  if (guard !== undefined) {
    recordFiles(wholeRecord).forEach(([path, content]) => locked.set(path, content));
  }
  return {
    plan: sourcePlan,
    plans: whole.plans,
    folder,
    files,
    copies,
    ...(guard === undefined ? {} : { protectedPart: { files: locked, copies: lockedCopies } }),
    warnings: theme.warnings,
  };
}
