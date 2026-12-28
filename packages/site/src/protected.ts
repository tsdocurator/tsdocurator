/**
 * @fileoverview
 * @summary Splits a model into its public part and its protected part, for a site with sign-in (M10.3).
 * @description
 * The globs of `signIn.protect` name source files of the workspace. A build with sign-in makes
 * the site two times: one time from the whole model, and one time from the model that
 * {@linkcode publicModel} returns. The second one does not have the protected parts, so no page
 * and no data file of the public site can hold them (R-27).
 *
 * ```text
 *   whole model ----------------> every page  --> the protected folder (the content server)
 *        |
 *        +--> publicModel(...) -> public pages --> the output folder (the web server)
 *                                 + one empty page for each protected page
 * ```
 *
 * | A glob matches                    | Protected                                              |
 * | --------------------------------- | ------------------------------------------------------ |
 * | the `package.json` of a package   | the package, with its modules, symbols and examples    |
 * | a source file                     | its module, and the symbols that it declares           |
 * | a Markdown file                   | the resource, or the examples of the file              |
 * | a file that a document links to   | the copy of the file                                   |
 * | everything, with `**`             | the whole site                                         |
 *
 * @example
 * The model of the public pages
 * ```ts
 * publicModel(model, protection(['packages/secret/**']).covers);
 * ```
 * @author MathAid
 */

import type {
  IDocModel,
  IDocSymbol,
  ILandingFile,
  IModuleTree,
  IProjectModel,
  IResource,
  IResourceTranslation,
  IViewNode,
  TModuleId,
  TSymbolRef,
} from '@tsdocurator/core/model';
import { htmlLinks, markdownLinks, resolveLocalLink } from '@tsdocurator/resources';
import { globToRegExp } from '@tsdocurator/workspace';

/**
 * @summary What the globs of a config protect.
 * @public
 */
export interface IProtection {
  /** Tells if a file of the workspace is protected, by its path relative to the root. */
  readonly covers: (path: string) => boolean;
  /** `true` when the glob `**` protects the whole site. */
  readonly everything: boolean;
}

/**
 * @summary Reads the globs of `signIn.protect`.
 *
 * @example
 * Example 1: One package
 * ```ts
 * protection(['packages/secret/**']).covers('packages/secret/src/index.ts'); // true
 * ```
 *
 * @example
 * Example 2: The whole site
 * ```ts
 * protection(['**']).everything; // true
 * ```
 *
 * @param {readonly string[]} globs The globs, relative to the workspace root.
 * @returns {IProtection} The files that they protect.
 *
 * @public
 */
export function protection(globs: readonly string[]): IProtection {
  const patterns = globs.map(globToRegExp);
  return {
    covers: (path) => patterns.some((pattern) => pattern.test(path)),
    everything: globs.some((glob) => /^(?:\.\/)?\*\*(?:\/\*{0,2})?$/.test(glob)),
  };
}

/**
 * @summary Joins the folder of a project and a file of the project.
 * @param {string} dir The folder, `''` for the root.
 * @param {string} file The file, relative to the folder.
 * @returns {string} The file, relative to the workspace root.
 */
function inProject(dir: string, file: string): string {
  return dir === '' ? file : `${dir}/${file}`;
}

/**
 * @summary Keeps the entries of a record whose key and value pass a test.
 * @template T The type of the values.
 * @param {Readonly<Record<string, T>>} record The record.
 * @param {(key: string, value: T) => boolean} keep The test.
 * @returns {Record<string, T>} The entries that stay.
 */
function pick<T>(
  record: Readonly<Record<string, T>>,
  keep: (key: string, value: T) => boolean,
): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([key, value]) => keep(key, value)));
}

/**
 * @summary The ids of a model that a site does not have.
 * @internal
 */
export interface IHidden {
  /** The names of the projects. */
  readonly projects: ReadonlySet<string>;
  /** The ids of the modules. */
  readonly modules: ReadonlySet<TModuleId>;
  /** The references of the symbols, with their members. */
  readonly symbols: ReadonlySet<TSymbolRef>;
}

/**
 * @summary Finds the protected projects, modules and symbols.
 * @param {IDocModel} model The model.
 * @param {(path: string) => boolean} covers Tells if a file is protected.
 * @returns {IHidden} The ids.
 */
function hiddenOf(model: IDocModel, covers: (path: string) => boolean): IHidden {
  const projects = new Set<string>();
  const modules = new Set<TModuleId>();
  const symbols = new Set<TSymbolRef>();
  for (const project of model.projects) {
    const { dir, name } = project.info;
    if (covers(inProject(dir, 'package.json'))) {
      projects.add(name);
    }
    for (const record of Object.values(project.tree?.modules ?? {})) {
      if (
        projects.has(name) ||
        (record.file !== undefined && covers(inProject(dir, record.file)))
      ) {
        modules.add(record.id);
      }
    }
  }
  const isHidden = (symbol: IDocSymbol): boolean => {
    if (symbols.has(symbol.id)) {
      return true;
    }
    const parent = symbol.parent === undefined ? undefined : model.symbols[symbol.parent];
    const hidden =
      projects.has(symbol.project) ||
      modules.has(symbol.page.module) ||
      covers(symbol.source.file) ||
      (parent !== undefined && isHidden(parent));
    if (hidden) {
      symbols.add(symbol.id);
    }
    return hidden;
  };
  Object.values(model.symbols).forEach(isHidden);
  return { projects, modules, symbols };
}

/**
 * @summary Removes the protected modules and names from the tree of a project.
 * @param {IModuleTree} tree The tree.
 * @param {string} dir The folder of the project.
 * @param {IHidden} hidden The protected ids.
 * @param {(path: string) => boolean} covers Tells if a file is protected.
 * @returns {IModuleTree} The tree of the public site.
 */
function publicTree(
  tree: IModuleTree,
  dir: string,
  hidden: IHidden,
  covers: (path: string) => boolean,
): IModuleTree {
  const nodes = (list: readonly IViewNode[]): IViewNode[] =>
    list
      .filter((node) => !hidden.modules.has(node.module))
      .map((node) => ({ ...node, children: nodes(node.children) }));
  return {
    ...tree,
    modules: Object.fromEntries(
      Object.entries(tree.modules)
        .filter(([id]) => !hidden.modules.has(id))
        .map(([id, record]) => [
          id,
          {
            ...record,
            exports: record.exports.filter(
              (entry) =>
                !(entry.target !== undefined && hidden.symbols.has(entry.target)) &&
                !(entry.module !== undefined && covers(inProject(dir, entry.module))),
            ),
          },
        ]),
    ),
    imports: nodes(tree.imports),
    files: { ...tree.files, children: nodes(tree.files.children) },
    canonical: Object.fromEntries(
      Object.entries(tree.canonical)
        .filter(([id, place]) => !hidden.symbols.has(id) && !hidden.modules.has(place.module))
        .map(([id, place]) => [
          id,
          {
            ...place,
            alsoExportedFrom: place.alsoExportedFrom.filter(
              (each) => !hidden.modules.has(each.module),
            ),
          },
        ]),
    ),
    diagnostics: [],
  };
}

/**
 * @summary Returns the files that the public documents link to.
 * @param {IDocModel} model The model of the public site, with every asset of the workspace.
 * @returns {ReadonlySet<string>} The paths of the files, relative to the workspace root.
 */
function linkedFiles(model: IDocModel): ReadonlySet<string> {
  const out = new Set<string>();
  const add = (from: string, body: string, format: 'markdown' | 'html' = 'markdown'): void => {
    for (const link of (format === 'html' ? htmlLinks(body) : markdownLinks(body)).links) {
      const target = resolveLocalLink(from, link.href);
      if (target !== undefined) {
        out.add(target);
      }
    }
  };
  for (const resource of model.resources ?? []) {
    add(resource.path, resource.body);
    Object.values(resource.translations).forEach((file) => add(file.path, file.body));
  }
  for (const file of model.examples ?? []) {
    add(file.path, file.title);
    add(file.path, file.intro);
    for (const example of file.examples) {
      add(file.path, [example.title, example.description, example.notes ?? ''].join('\n\n'));
    }
  }
  if (model.landing !== undefined) {
    const { format, translations } = model.landing;
    for (const text of [model.landing, ...Object.values(translations)]) {
      add(text.path, text.body, format);
    }
  }
  return out;
}

/**
 * @summary Returns the projects and the symbols of a model without some of them, and without the references to them.
 * @param {IDocModel} model The model.
 * @param {IHidden} hidden The ids that go away.
 * @param {(path: string) => boolean} covers Tells if a file goes away.
 * @param {boolean} keepsDocs `true` to keep a doc comment that comes from a symbol that goes away.
 * @returns {Pick<IDocModel, 'projects' | 'symbols'>} The projects and the symbols that stay.
 * @internal
 */
export function withoutIds(
  model: IDocModel,
  hidden: IHidden,
  covers: (path: string) => boolean,
  keepsDocs: boolean,
): Pick<IDocModel, 'projects' | 'symbols'> {
  const projects = model.projects
    .filter((project) => !hidden.projects.has(project.info.name))
    .map((project): IProjectModel => ({
      ...project,
      ...(project.tree === undefined
        ? {}
        : { tree: publicTree(project.tree, project.info.dir, hidden, covers) }),
      ...(project.moduleLinks === undefined
        ? {}
        : { moduleLinks: pick(project.moduleLinks, (id) => !hidden.modules.has(id)) }),
    }));
  const symbols = Object.fromEntries(
    Object.values(model.symbols)
      .filter((symbol) => !hidden.symbols.has(symbol.id))
      .map((symbol): [TSymbolRef, IDocSymbol] => {
        const { doc, inheritedFrom, ...rest } = symbol;
        const borrowed =
          !keepsDocs && inheritedFrom !== undefined && hidden.symbols.has(inheritedFrom);
        return [
          symbol.id,
          {
            ...rest,
            ...(symbol.members === undefined
              ? {}
              : { members: symbol.members.filter((id) => !hidden.symbols.has(id)) }),
            ...(borrowed || doc === undefined ? {} : { doc }),
            ...(borrowed || inheritedFrom === undefined ? {} : { inheritedFrom }),
          },
        ];
      }),
  );
  return { projects, symbols };
}

/**
 * @summary Returns a model without its protected parts: the public site comes from it.
 *
 * @description
 * The function removes the protected projects, modules, symbols, documents, examples and
 * files, and every reference to them that the pages show: the exports of a module, the other
 * modules of a symbol, and a doc comment that comes from a protected symbol. A file that only
 * protected documents link to goes away too.
 *
 * The text that a public file has stays as the author wrote it. A public function whose
 * signature names a protected type shows the name of the type, with no link.
 *
 * @example
 * Example 1: The public packages
 * ```ts
 * publicModel(model, protection(['packages/secret/**']).covers).projects.map((project) => project.info.name);
 * ```
 *
 * @example
 * Example 2: The public documents
 * ```ts
 * publicModel(model, (path) => path.startsWith('docs/internal/')).resources;
 * ```
 *
 * @param {IDocModel} model The model.
 * @param {(path: string) => boolean} covers Tells if a file is protected.
 * @returns {IDocModel} The public part. The model does not change.
 *
 * @public
 */
export function publicModel(model: IDocModel, covers: (path: string) => boolean): IDocModel {
  const hidden = hiddenOf(model, covers);
  const { projects, symbols } = withoutIds(model, hidden, covers, false);
  const { landing, ...rest } = model;
  const resources = model.resources?.flatMap((resource): IResource[] =>
    covers(resource.path) ||
    (resource.project !== undefined && hidden.projects.has(resource.project))
      ? []
      : [
          {
            ...resource,
            translations: pick<IResourceTranslation>(
              resource.translations,
              (_locale, file) => !covers(file.path),
            ),
          },
        ],
  );
  const publicLanding: ILandingFile | undefined =
    landing === undefined || covers(landing.path)
      ? undefined
      : {
          ...landing,
          translations: pick(landing.translations, (_locale, text) => !covers(text.path)),
        };
  const filtered: IDocModel = {
    ...rest,
    projects,
    symbols,
    ...(resources === undefined ? {} : { resources }),
    ...(model.examples === undefined
      ? {}
      : {
          examples: model.examples.filter(
            (file) => !covers(file.path) && !hidden.projects.has(file.project),
          ),
        }),
    ...(publicLanding === undefined ? {} : { landing: publicLanding }),
    diagnostics: [],
  };
  if (model.assets === undefined) {
    return filtered;
  }
  const linked = linkedFiles(filtered);
  return { ...filtered, assets: model.assets.filter((path) => linked.has(path) && !covers(path)) };
}
