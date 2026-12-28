/**
 * @fileoverview
 * @summary Decides which pages the site has, where each page goes, and how a reference becomes a URL.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import {
  MODULE_KIND,
  PROJECT_ROLE,
  PROJECT_STATUS,
  type IDocModel,
  type IDocSymbol,
  type IExampleFile,
  type IModuleRecord,
  type IProjectModel,
  type TModuleId,
  type TSymbolRef,
} from '@tsdocurator/core/model';

import { moduleIds, moduleTree } from '../module-tree/index.ts';
import { anchorFor, fileNameFor, moduleFolder } from '../urls/index.ts';
import type {
  IModuleExport,
  IModulePage,
  IPlanOptions,
  IResourcePage,
  ISitePlan,
  ISymbolPage,
  ITranslatedFile,
} from './plan.types.ts';
import { exampleFileAnchor, isPrivate, topOf } from './plan.utils.ts';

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
    if (project.status !== PROJECT_STATUS.DOCUMENTED || tree === undefined) {
      continue;
    }
    const library = project.info.role === PROJECT_ROLE.LIBRARY;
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
      ...moduleIds(moduleTree(project)).filter(
        (id) => tree.modules[id]?.kind !== MODULE_KIND.DIRECTORY,
      ),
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
