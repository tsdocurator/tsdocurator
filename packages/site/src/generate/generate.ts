/**
 * @fileoverview
 * @summary Makes every file of the static site from the linked model, in memory.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import {
  PROJECT_STATUS,
  type IDocModel,
  type ILinkedReference,
  type ILinkTarget,
} from '@tsdocurator/core/model';
import { buildTheme } from '@tsdocurator/theme';

import { planBrand } from '../brand/index.ts';
import {
  RUNTIME_MESSAGES,
  cardsScript,
  dataScript,
  messagesScript,
  navNodes,
  navScript,
  messageKeys,
} from '../data-scripts/index.ts';
import { guidePage } from '../guide-page/index.ts';
import { createTranslator } from '../i18n/index.ts';
import { deprecatedPage, indexPage, treePage, usePage } from '../javadoc-pages/index.ts';
import { overviewPage } from '../landing/index.ts';
import { NOT_FOUND, notFoundPage } from '../layout/index.ts';
import { modulePage } from '../module-page/index.ts';
import { moduleTree } from '../module-tree/index.ts';
import { navFileOf } from '../page-context/index.ts';
import type { IPageWriter } from '../page-writer/page-writer.types.ts';
import { planSite } from '../plan/index.ts';
import type { ISitePlan } from '../plan/plan.types.ts';
import { planPlayground } from '../playground/index.ts';
import { protection, publicModel } from '../protected/index.ts';
import { findRelations } from '../relations/index.ts';
import { resourceIndexPage, resourcePage } from '../resource-pages/index.ts';
import { rootFiles, localeFonts, wholeRecords, writerOf } from '../root-files/index.ts';
import { searchIndexScript } from '../search/index.ts';
import { lockAddresses, lockedPage } from '../sign-in/index.ts';
import { assetFiles } from '../site-assets/index.ts';
import type { ISiteContext } from '../site.types.ts';
import { symbolPage } from '../symbol-page/index.ts';
import {
  movedFiles,
  movedPages,
  packPages,
  versionFolder,
  versionKind,
} from '../versions/index.ts';
import { VERSION_KIND } from '../versions/versions.const.ts';
import type { IVersionRecord } from '../versions/versions.types.ts';
import { visibleModel } from '../visibility/index.ts';
import { SEARCH_WORKER_SIZE } from './generate.const.ts';
import type { IGeneratedSite, IGenerateOptions, IVersionBase } from './generate.types.ts';
import { buildHash, sourceUrlOf } from './generate.utils.ts';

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
    const fontsHref = localeFonts(theme, locale);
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
  for (const project of model.projects.filter(
    (each) => each.status === PROJECT_STATUS.DOCUMENTED,
  )) {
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
 * The function plans the pages with `planSite`. Then it writes the overview, the guide, and one
 * page for each planned module and symbol. It also writes the sidebar data of each documented
 * project, and the static assets. Last, it writes the files of the root for this version and
 * `options.versions`. Links in comments use the resolved references of the model, so the function
 * does not resolve anything again.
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
        ...(playground === undefined ? [] : messageKeys('playground')),
        ...(options.signIn === undefined ? [] : messageKeys('signIn')),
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
  // The style sheet names the fonts, so they are public too.
  theme.copies.forEach((file, path) => copies.set(`${folder}/${path}`, file));

  // The addresses of these files have the hash. So a browser never uses a file of an earlier build
  // of the same folder (R-18).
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
    kind: options.channel === undefined ? versionKind(version) : VERSION_KIND.CHANNEL,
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
    ...(theme.hasFonts ? { hasFonts: true } : {}),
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
      theme,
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
