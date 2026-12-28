/**
 * @fileoverview
 * @summary Decides which pages the site has, where each page goes, and how a reference becomes a URL.
 * @description
 * {@linkcode planSite} reads the linked model once and makes a {@linkcode ISitePlan}:
 *
 * ```text
 *   documented project --> its module pages: every entry point, every barrel that it reaches, and every
 *                          module that holds a symbol page. A project with no entry points: every file
 *                          that exports something or has a file overview
 *   top-level symbol   --> a symbol page in the folder of its page module, if the module is public
 *                          (or the project is not a library)
 *   member             --> an anchor on the page of its top-level symbol, if it is not private
 *   type with uses     --> a "Use" page: <module folder>/~use/<file name>.html
 *   whole site         --> tree.html, deprecated.html, index-all.html
 *   resource           --> resources/<path>.html, and resources.html, the list of all (M8)
 *   asset              --> <version>/assets/<path>: one copy for every locale
 * ```
 *
 * A symbol of an internal module of a library has no page, so links to it are plain text.
 *
 * @example
 * Find the URL of a member
 * ```ts
 * const plan = planSite(model, { version: '1.0.0', locale: 'en' });
 * plan.pathOf({ ref: '@fx/lib:PriorityQueue#peek' }); // '1.0.0/en/api/@fx/lib/PriorityQueue.html#peek'
 * ```
 * @author MathAid
 */

import type {
  IDocModel,
  IDocSymbol,
  IExampleFile,
  ILinkTarget,
  IModuleRecord,
  IProjectModel,
  IResource,
  TModuleId,
  TSymbolRef,
} from '@tsdocurator/core/model';

import { moduleIds, moduleTree } from './module-tree.ts';
import { anchorFor, fileNameFor, moduleFolder } from './urls.ts';

/**
 * @summary The options of {@linkcode planSite}.
 * @public
 */
export interface IPlanOptions {
  /** The version folder of the site, for example `1.0.0`. */
  readonly version: string;
  /** The locale folder of the site, for example `en`. */
  readonly locale: string;
  /** The plan of the whole site, for the plan of its public part: a page has the same path in both. */
  readonly whole?: ISitePlan;
}

/**
 * @summary One name that a module page lists.
 * @public
 */
export interface IModuleExport {
  /** The name in this module. A module can export a symbol with another name than its page has. */
  readonly name: string;
  /** The symbol. */
  readonly symbol: IDocSymbol;
}

/**
 * @summary One module page of the site.
 * @public
 */
export interface IModulePage {
  /** The path of the page in the output folder. */
  readonly path: string;
  /** The project of the module. */
  readonly project: IProjectModel;
  /** The module record. Not there for the page of a project with no root entry point. */
  readonly record?: IModuleRecord;
  /** The top-level symbols whose page is in this module, in model order. */
  readonly symbols: readonly IDocSymbol[];
  /** What the page lists: `symbols`, then the other symbols that the module exports. Their page is in another module, such as the entry point. */
  readonly exports: readonly IModuleExport[];
}

/**
 * @summary One symbol page of the site.
 * @public
 */
export interface ISymbolPage {
  /** The path of the page in the output folder. */
  readonly path: string;
  /** The top-level symbol of the page. */
  readonly symbol: IDocSymbol;
  /** The id of the module of the page. */
  readonly module: TModuleId;
}

/**
 * @summary Every page of the site, and the URL of every target.
 * @public
 */
export interface ISitePlan {
  /** The folder of the pages of this version and locale, for example `1.0.0/en`. */
  readonly prefix: string;
  /** The version folder. */
  readonly version: string;
  /** The path of the overview page. */
  readonly overview: string;
  /** The path of the local-server guide page. */
  readonly guide: string;
  /** The path of the hierarchy page: the class and interface trees of every package. */
  readonly tree: string;
  /** The path of the deprecated list of the whole site, with one section for each package. */
  readonly deprecated: string;
  /** The path of the A–Z index of every symbol and member. */
  readonly index: string;
  /** The module pages, by module id. The page of a project with no root entry point has the project name as id. */
  readonly modules: ReadonlyMap<TModuleId, IModulePage>;
  /** The symbol pages, by the reference of their top-level symbol. */
  readonly symbols: ReadonlyMap<TSymbolRef, ISymbolPage>;
  /** Returns the output path of a target, with an anchor for a member, or `undefined` when it has no page. */
  readonly pathOf: (target: ILinkTarget) => string | undefined;
  /** Returns the path of the page of a project. */
  readonly projectPath: (project: IProjectModel) => string;
  /** Returns the path of the "Use" page of a top-level symbol, or `undefined` when the symbol has no page. */
  readonly usePathOf: (ref: TSymbolRef) => string | undefined;
  /** The resource pages, by the path of the resource. */
  readonly resources: ReadonlyMap<string, IResourcePage>;
  /** The whole-file translations, by their path: the resource and the locale (M8.3). */
  readonly translations: ReadonlyMap<string, ITranslatedFile>;
  /** The files of the landing page. A link to one of them goes to the overview. */
  readonly landing: ReadonlySet<string>;
  /** The path of the list of all resources, when the site has resources. */
  readonly resourceIndex?: string;
  /** Returns the output path of the copy of an asset, by its path in the workspace. */
  readonly assetPath: (path: string) => string;
  /** The assets of the site, by their path in the workspace. */
  readonly assets: ReadonlySet<string>;
  /** The example files of each module page, by module id: the files of its folder first. */
  readonly examples: ReadonlyMap<TModuleId, readonly IExampleFile[]>;
  /** Returns the path and the anchor of the examples of an example file, or `undefined` when no page shows them. */
  readonly examplesPath: (file: string) => string | undefined;
  /** Returns the module page of a source file, by its path in the workspace, when the file has one. */
  readonly fileModule: (path: string) => TModuleId | undefined;
}

/**
 * @summary The place of a whole-file translation in the site: the page of its source, in its locale.
 * @public
 */
export interface ITranslatedFile {
  /** The path of the source, for example `docs/GUIDE.md`. */
  readonly source: string;
  /** The locale of the translation. */
  readonly locale: string;
}

/**
 * @summary The page of one resource.
 * @public
 */
export interface IResourcePage {
  /** The output path, for example `1.0.0/en/resources/docs/GUIDE.html`. */
  readonly path: string;
  /** The resource. */
  readonly resource: IResource;
}

/**
 * @summary Tells if a member is private: it has the `private` modifier or a `#` name.
 * @description
 * As in Javadoc, private members are not part of the API. The pages do not show them, and
 * links to them are plain text.
 * @param {IDocSymbol} member The member.
 * @returns {boolean} `true` when the member is private.
 * @public
 */
export function isPrivate(member: IDocSymbol): boolean {
  return member.modifiers.includes('private') || member.name.replace(/^"/, '').startsWith('#');
}

/**
 * @summary Returns the top-level symbol of a symbol: the symbol itself, or the last parent.
 * @param {IDocModel} model The model.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {IDocSymbol} The top-level symbol.
 */
function topOf(model: IDocModel, symbol: IDocSymbol): IDocSymbol {
  let current = symbol;
  for (let parent = current.parent; parent !== undefined; parent = current.parent) {
    const next = model.symbols[parent];
    if (next === undefined) {
      break;
    }
    current = next;
  }
  return current;
}

/**
 * @summary Returns the anchor of an example file on its page.
 * @param {IExampleFile} file The file.
 * @returns {string} The anchor, for example `examples-packages-core-src-state`.
 * @public
 */
export function exampleFileAnchor(file: IExampleFile): string {
  return `examples-${exampleSlug(file.path.replace(/(?:^|\/)EXAMPLES\.\w+$|\.example\.\w+$/i, ''))}`;
}

/**
 * @summary Returns the anchor of an example on its page.
 * @param {string} id The id of the example.
 * @returns {string} The anchor, for example `example-core-views`.
 * @public
 */
export function exampleAnchor(id: string): string {
  return `example-${exampleSlug(id)}`;
}

/**
 * @summary Makes an id or a path safe for an anchor.
 * @param {string} text The id or the path.
 * @returns {string} The text with `-` in place of every other character than letters, numbers and `_`.
 */
function exampleSlug(text: string): string {
  return text
    .replace(/[^\p{L}\p{N}_]+/gu, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

/**
 * @summary Finds the module page that shows an example file.
 * @description
 * `NAME.example.md` belongs to the module `NAME` beside it, when that module has a page. Any
 * other file belongs to the module of its folder. A folder whose `index` module has no page
 * is part of the entry point above it, so the function goes up, one folder at a time:
 *
 * ```text
 *   packages/core/src/testing/EXAMPLES.md --> src/testing/index.ts  @webkrnl/core/testing
 *   packages/core/src/state/EXAMPLES.md   --> src/state/index.ts    a barrel of @webkrnl/core
 *   packages/core/src/notes/EXAMPLES.md   --> src/notes/index.ts    no page
 *                                         --> src/index.ts          @webkrnl/core
 * ```
 *
 * At the folder of the project, the file belongs to the page of the project.
 * @param {IExampleFile} file The file.
 * @param {readonly IProjectModel[]} projects The projects.
 * @param {ReadonlyMap<string, TModuleId>} files The module pages, by source file.
 * @param {ReadonlyMap<TModuleId, IModulePage>} modules The module pages, by id.
 * @returns {TModuleId | undefined} The module, or `undefined` when the project has no pages.
 */
function exampleModule(
  file: IExampleFile,
  projects: readonly IProjectModel[],
  files: ReadonlyMap<string, TModuleId>,
  modules: ReadonlyMap<TModuleId, IModulePage>,
): TModuleId | undefined {
  const find = (base: string): TModuleId | undefined => {
    for (const extension of ['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs']) {
      const id = files.get(`${base}.${extension}`);
      if (id !== undefined) {
        return id;
      }
    }
    return undefined;
  };
  const beside = /\.example\.\w+$/i.test(file.path)
    ? find(file.path.replace(/\.example\.\w+$/i, ''))
    : undefined;
  if (beside !== undefined) {
    return beside;
  }
  const root = projects.find((project) => project.info.name === file.project)?.info.dir ?? '';
  let folder = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : '';
  while (folder !== '' && (root === '' || folder.startsWith(root))) {
    const id = find(`${folder}/index`);
    if (id !== undefined) {
      return id;
    }
    folder = folder.includes('/') ? folder.slice(0, folder.lastIndexOf('/')) : '';
  }
  return modules.has(file.project) ? file.project : undefined;
}

/**
 * @summary Lists what a module page shows: its own symbols, then the other symbols that it exports.
 * @param {IDocModel} model The model.
 * @param {IModuleRecord | undefined} record The module.
 * @param {readonly IDocSymbol[]} own The symbols whose page is in the module.
 * @returns {IModuleExport[]} The names. A symbol is in the list one time.
 */
function exportsOf(
  model: IDocModel,
  record: IModuleRecord | undefined,
  own: readonly IDocSymbol[],
): IModuleExport[] {
  const listed = new Map<TSymbolRef, IModuleExport>(
    own.map((symbol) => [symbol.id, { name: symbol.page.name, symbol }]),
  );
  for (const { name, target } of record?.exports ?? []) {
    const symbol = target === undefined ? undefined : model.symbols[target];
    if (symbol !== undefined && !listed.has(symbol.id)) {
      listed.set(symbol.id, { name, symbol });
    }
  }
  return [...listed.values()];
}

/**
 * @summary Plans the pages of the site from the linked model.
 *
 * @description
 * The function gives a page to every entry point of every documented project, to every barrel
 * that an entry point reaches, to every public module that holds the page of a top-level
 * symbol, and to every top-level symbol on such a module. In a project that is not a library,
 * every module counts as public, because an application has no entry points. A project with no
 * root entry point gets a project page at the folder of its name.
 *
 * @example
 * Example 1: Count the pages
 * ```ts
 * const plan = planSite(model, { version: '1.0.0', locale: 'en' });
 * plan.modules.size + plan.symbols.size;
 * ```
 *
 * @example
 * Example 2: The URL of a module
 * ```ts
 * plan.pathOf({ module: '@fx/lib/collections' }); // '1.0.0/en/api/@fx/lib/collections/index.html'
 * ```
 *
 * @param {IDocModel} model The linked model.
 * @param {IPlanOptions} options The version and the locale.
 * @returns {ISitePlan} The plan.
 *
 * @public
 */
export function planSite(model: IDocModel, options: IPlanOptions): ISitePlan {
  const prefix = `${options.version}/${options.locale}`;
  const modules = new Map<TModuleId, IModulePage>();
  const files = new Map<string, TModuleId>();
  const symbols = new Map<TSymbolRef, ISymbolPage>();
  const usedNames = new Map<string, Set<string>>();
  const folderPath = (id: TModuleId): string => `${prefix}/api/${moduleFolder(id)}`;

  for (const project of model.projects) {
    const tree = project.tree;
    if (project.status !== 'documented' || tree === undefined) {
      continue;
    }
    const library = project.info.role === 'library';
    const pageable = (record: IModuleRecord | undefined): boolean =>
      record !== undefined && (!library || record.visibility === 'public');
    const symbolsOf = new Map<TModuleId, IDocSymbol[]>();
    for (const symbol of Object.values(model.symbols)) {
      if (
        symbol.project === project.info.name &&
        symbol.parent === undefined &&
        pageable(tree.modules[symbol.page.module])
      ) {
        symbolsOf.set(symbol.page.module, [...(symbolsOf.get(symbol.page.module) ?? []), symbol]);
      }
    }
    const ids = new Set<TModuleId>([
      // A folder of an application has no page. It only holds the modules under it.
      ...moduleIds(moduleTree(project)).filter((id) => tree.modules[id]?.kind !== 'directory'),
      ...symbolsOf.keys(),
    ]);
    for (const id of ids) {
      const record = tree.modules[id];
      const folder = folderPath(id);
      modules.set(id, {
        path: `${folder}/index.html`,
        project,
        ...(record === undefined ? {} : { record }),
        symbols: symbolsOf.get(id) ?? [],
        exports: exportsOf(model, record, symbolsOf.get(id) ?? []),
      });
      if (record?.file !== undefined) {
        files.set(project.info.dir === '' ? record.file : `${project.info.dir}/${record.file}`, id);
      }
      const used = usedNames.get(folder) ?? new Set<string>(['index']);
      usedNames.set(folder, used);
      for (const symbol of symbolsOf.get(id) ?? []) {
        symbols.set(symbol.id, {
          path:
            options.whole?.symbols.get(symbol.id)?.path ??
            `${folder}/${fileNameFor(symbol.page.name, used)}.html`,
          symbol,
          module: id,
        });
      }
    }
    if (!modules.has(project.info.name)) {
      modules.set(project.info.name, {
        path: `${folderPath(project.info.name)}/index.html`,
        project,
        symbols: [],
        exports: [],
      });
    }
  }

  const resources = new Map<string, IResourcePage>(
    (model.resources ?? []).map((resource) => [
      resource.path,
      {
        path: `${prefix}/resources/${resource.path.replace(/\.(md|markdown)$/i, '.html')}`,
        resource,
      },
    ]),
  );

  const translations = new Map<string, ITranslatedFile>(
    (model.resources ?? []).flatMap((resource) =>
      Object.entries(resource.translations).map(
        ([locale, file]) => [file.path, { source: resource.path, locale }] as const,
      ),
    ),
  );

  const examples = new Map<TModuleId, IExampleFile[]>();
  const examplePages = new Map<string, string>();
  for (const file of model.examples ?? []) {
    const id = exampleModule(file, model.projects, files, modules);
    const page = id === undefined ? undefined : modules.get(id);
    if (id !== undefined && page !== undefined) {
      examples.set(id, [...(examples.get(id) ?? []), file]);
      examplePages.set(file.path, `${page.path}#${exampleFileAnchor(file)}`);
    }
  }

  return {
    prefix,
    version: options.version,
    assets: new Set(model.assets ?? []),
    examples,
    examplesPath: (file) => examplePages.get(file),
    resources,
    translations,
    landing: new Set(
      model.landing === undefined
        ? []
        : [model.landing, ...Object.values(model.landing.translations)].map((text) => text.path),
    ),
    ...(resources.size === 0 ? {} : { resourceIndex: `${prefix}/resources.html` }),
    assetPath: (path) => `${options.version}/files/${path}`,
    fileModule: (path) => files.get(path),
    overview: `${prefix}/index.html`,
    guide: `${prefix}/guide/local-server.html`,
    tree: `${prefix}/tree.html`,
    deprecated: `${prefix}/deprecated.html`,
    index: `${prefix}/index-all.html`,
    modules,
    symbols,
    projectPath: (project) => `${folderPath(project.info.name)}/index.html`,
    // The "Use" pages of a folder go in its "~use" folder. moduleFolder writes "~" only before
    // hex digits, so no module folder has that name.
    usePathOf: (ref) => {
      const path = symbols.get(ref)?.path;
      return path === undefined ? undefined : path.replace(/\/([^/]+)$/, '/~use/$1');
    },
    pathOf: (target) => {
      if (target.module !== undefined) {
        return modules.get(target.module)?.path;
      }
      if (target.ref === undefined) {
        return undefined;
      }
      const symbol = model.symbols[target.ref];
      if (symbol === undefined) {
        return undefined;
      }
      for (
        let current: IDocSymbol | undefined = symbol;
        current?.parent !== undefined;
        current = model.symbols[current.parent]
      ) {
        if (isPrivate(current)) {
          return undefined;
        }
      }
      const top = topOf(model, symbol);
      const page = symbols.get(top.id);
      if (page === undefined) {
        return undefined;
      }
      return top.id === symbol.id
        ? page.path
        : `${page.path}#${anchorFor(symbol.id.slice(top.id.length))}`;
    },
  };
}
