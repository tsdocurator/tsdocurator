/**
 * @fileoverview
 * @summary Builds the module tree of one project: module records, the Imports and Files views, and the page of each symbol.
 * @description
 * {@linkcode buildModuleTree} implements section 6.3 of `docs/ARCHITECTURE.md` (P-024). It
 * gets a project of the workspace and the extraction of its config, and reads only the
 * files in the folder of the project:
 *
 * ```text
 *   entry points (exports) --re-exports--> barrels --re-exports--> ...      Imports view
 *   folders --> sub-folders, barrels, files                                Files view
 *   symbol --> shallowest entry that exports it, else a namespace export,
 *              else the nearest barrel above it that exports it, else its file   canonical page
 * ```
 *
 * A barrel is a file with a barrel name (`index.ts` and the like) or a file that only
 * re-exports. A module is public when an entry point reaches it through re-exports.
 *
 * @example
 * Build the tree of a library
 * ```ts
 * const tree = buildModuleTree(project, extraction);
 * tree.imports.map((node) => node.module); // ['@fx/lib', '@fx/lib/collections']
 * ```
 * @author MathAid
 */

import type {
  ICanonicalPlace,
  IAlsoExported,
  IModuleExtraction,
  IModuleRecord,
  IModuleTree,
  IProjectExtraction,
  IProjectInfo,
  IViewNode,
  IWorkspaceDiagnostic,
  TModuleId,
  TSymbolId,
} from '@tsdocurator/core/model';

import { DEFAULT_CONDITIONS, resolveEntryPoints, type IEntryPoint } from './entries.ts';
import { globToRegExp } from './glob.ts';

/**
 * @summary The options of {@linkcode buildModuleTree}.
 * @public
 */
export interface ITreeOptions {
  /** The file names of barrels. Default: {@linkcode DEFAULT_BARRELS}. */
  readonly barrels?: readonly string[];
  /** Which modules the Files view shows. Default: `public` for a library, `all` for other roles. */
  readonly visibility?: 'public' | 'internal' | 'all';
  /** The preferred `exports` conditions. Default: `DEFAULT_CONDITIONS`. */
  readonly conditions?: readonly string[];
  /** Symbol id to module id: the page of a symbol, set in the config. */
  readonly canonical?: Readonly<Record<TSymbolId, TModuleId>>;
  /** Globs of files, relative to the project folder, that the tree leaves out. Default: {@linkcode DEFAULT_EXCLUDES}. */
  readonly exclude?: readonly string[];
}

/**
 * @summary The files that a module tree leaves out by default: tests.
 * @description
 * A `tsconfig.json` often includes the tests of a package, so their files are in the
 * program. They are not part of the documented API.
 * @type {readonly string[]}
 * @public
 */
export const DEFAULT_EXCLUDES: readonly string[] = [
  '**/test/**',
  '**/tests/**',
  '**/__tests__/**',
  '**/*.spec.*',
  '**/*.test.*',
];

/**
 * @summary The default file names of barrels.
 * @type {readonly string[]}
 * @public
 */
export const DEFAULT_BARRELS: readonly string[] = [
  'index.ts',
  'index.tsx',
  'index.mts',
  'index.cts',
  'index.js',
  'index.jsx',
  'index.mjs',
  'index.cjs',
];

/**
 * @summary A re-export edge between two files of the project.
 */
interface IEdge {
  /** The file that the statement points to, relative to the project folder. */
  readonly to: string;
  /** The namespace name of `export * as name from`. */
  readonly namespace?: string;
}

/**
 * @summary One candidate page of a symbol.
 */
interface ICandidate extends IAlsoExported {
  /** The order of preference: lower is better. */
  readonly rank: number;
  /** The kind of export that makes the candidate. */
  readonly reason: 'entry' | 'namespace';
}

/**
 * @summary Returns the folder part of a path.
 * @param {string} path The path, with `/` separators.
 * @returns {string} The folder, or `''`.
 */
function folderOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash);
}

/**
 * @summary Returns the file part of a symbol id: the text before the first `:`.
 * @param {TSymbolId} id The symbol id.
 * @returns {string} The file, relative to the folder of the config.
 */
function fileOfId(id: TSymbolId): string {
  return id.slice(0, id.indexOf(':'));
}

/**
 * @summary Builds the module tree of one project.
 *
 * @description
 * The function keeps the modules of `extraction` whose files are in the folder of the
 * project and are not excluded (tests, by default), with paths relative to that folder.
 * Then it does these steps:
 *
 * 1. It maps the `exports` of the project to entry points (`resolveEntryPoints`).
 * 2. It marks barrels, and marks each module that an entry point reaches as public.
 * 3. It makes the Imports view: each entry point, with the barrels that it reaches as
 *    children, nested as the re-exports nest. A file that is not a barrel passes its
 *    re-exports through. A barrel stands under the first parent that reaches it.
 * 4. It makes the Files view: folders, then barrels, then other files, by name.
 * 5. It chooses the page of each top-level symbol: the config, a `@canonical` tag, the
 *    shallowest entry point that exports it, a namespace export, the nearest barrel
 *    above its file that exports it, or its file.
 * 6. It reports unmapped entry points, a library with no entry point, `export *`
 *    conflicts and re-export cycles.
 *
 * @example
 * Example 1: A library
 * ```ts
 * const tree = buildModuleTree(project, extraction);
 * tree.canonical['src/utils/clamp.ts:clamp']; // { module: '@fx/lib', name: 'limit', reason: 'entry', ... }
 * ```
 *
 * @example
 * Example 2: Show internal modules in the Files view of a library
 * ```ts
 * buildModuleTree(project, extraction, { visibility: 'all' }).files;
 * ```
 *
 * @param {IProjectInfo} project The project, with its folder and config relative to the workspace root.
 * @param {IProjectExtraction} extraction The extraction of the config of the project.
 * @param {ITreeOptions} [options={}] Barrel names, visibility, conditions and canonical pages.
 * @returns {IModuleTree} The module tree.
 *
 * @public
 */
export function buildModuleTree(
  project: IProjectInfo,
  extraction: IProjectExtraction,
  options: ITreeOptions = {},
): IModuleTree {
  const diagnostics: IWorkspaceDiagnostic[] = [];
  const configDir = folderOf(project.config ?? '');
  const prefix =
    project.dir === configDir
      ? ''
      : configDir === ''
        ? `${project.dir}/`
        : `${project.dir.slice(configDir.length + 1)}/`;
  const local = (path: string): string | undefined =>
    path.startsWith(prefix) ? path.slice(prefix.length) : undefined;

  // 1. The modules of the project, with paths relative to its folder.
  const modules = new Map<string, IModuleExtraction>();
  const excluded = (options.exclude ?? DEFAULT_EXCLUDES).map(globToRegExp);
  for (const module of extraction.modules) {
    const file = local(module.file);
    if (file !== undefined && !excluded.some((pattern) => pattern.test(file))) {
      modules.set(file, module);
    }
  }
  const files = [...modules.keys()];
  const layoutPath = (path: string | undefined): string | undefined =>
    path === undefined ? undefined : local(path === '' ? '' : `${path}/`)?.replace(/\/$/, '');
  const rootDir = layoutPath(extraction.layout.rootDir);
  const outDir = layoutPath(extraction.layout.outDir);
  const declarationDir = layoutPath(extraction.layout.declarationDir);
  const { entries, diagnostics: entryProblems } = resolveEntryPoints(
    project.name,
    project.manifest,
    files,
    {
      ...(rootDir === undefined ? {} : { rootDir }),
      ...(outDir === undefined ? {} : { outDir }),
      ...(declarationDir === undefined ? {} : { declarationDir }),
    },
    options.conditions ?? DEFAULT_CONDITIONS,
  );
  diagnostics.push(...entryProblems);
  if (project.role === 'library' && entries.length === 0) {
    diagnostics.push({
      code: 'no-entry-points',
      severity: 'warning',
      message:
        'The library has no entry point that maps to a source file, so its Imports view is empty.',
      project: project.name,
    });
  }

  // 2. Barrels, re-export edges and public modules.
  const barrelNames = new Set(options.barrels ?? DEFAULT_BARRELS);
  const isBarrel = (file: string): boolean => {
    const module = modules.get(file);
    if (module === undefined) {
      return false;
    }
    const onlyReexports =
      module.exports.length > 0 &&
      module.reexports.length > 0 &&
      module.exports.every((entry) => !entry.local);
    return barrelNames.has(file.slice(file.lastIndexOf('/') + 1)) || onlyReexports;
  };
  const edges = new Map<string, IEdge[]>();
  for (const [file, module] of modules) {
    edges.set(
      file,
      module.reexports.flatMap((reexport) => {
        const to = reexport.file === undefined ? undefined : local(reexport.file);
        return to === undefined || !modules.has(to)
          ? []
          : [reexport.namespace === undefined ? { to } : { to, namespace: reexport.namespace }];
      }),
    );
  }
  const publicFiles = new Set<string>();
  const queue = entries.map((entry) => entry.file);
  while (queue.length > 0) {
    const file = queue.shift() as string;
    if (!publicFiles.has(file)) {
      publicFiles.add(file);
      queue.push(...(edges.get(file) ?? []).map((edge) => edge.to));
    }
  }

  // Module records: entry points, files and folders.
  const records: Record<TModuleId, IModuleRecord> = {};
  const fileId = (file: string): TModuleId => `${project.name}/${file}`;
  const folderId = (folder: string): TModuleId =>
    folder === '' ? `${project.name}/` : `${project.name}/${folder}/`;
  const recordOf = (
    base: Omit<IModuleRecord, 'exports' | 'doc'>,
    file: string | undefined,
  ): IModuleRecord => {
    const module = file === undefined ? undefined : modules.get(file);
    return {
      ...base,
      exports: module?.exports ?? [],
      ...(module?.doc === undefined ? {} : { doc: module.doc }),
    };
  };
  for (const entry of entries) {
    records[entry.importPath] = recordOf(
      {
        id: entry.importPath,
        kind: 'entry',
        name: entry.importPath,
        importPath: entry.importPath,
        file: entry.file,
        visibility: 'public',
      },
      entry.file,
    );
  }
  const folders = new Set<string>(['']);
  for (const file of files) {
    const visibility = publicFiles.has(file) ? 'public' : 'internal';
    records[fileId(file)] = recordOf(
      {
        id: fileId(file),
        kind: isBarrel(file) ? 'barrel' : 'file',
        name: file.slice(file.lastIndexOf('/') + 1),
        file,
        visibility,
      },
      file,
    );
    for (let folder = folderOf(file); folder !== ''; folder = folderOf(folder)) {
      folders.add(folder);
    }
  }
  const publicFolders = new Set<string>(publicFiles.size === 0 ? [] : ['']);
  for (const file of publicFiles) {
    for (let folder = folderOf(file); folder !== ''; folder = folderOf(folder)) {
      publicFolders.add(folder);
    }
  }
  for (const folder of folders) {
    records[folderId(folder)] = {
      id: folderId(folder),
      kind: 'directory',
      name: folder === '' ? project.name : folder.slice(folder.lastIndexOf('/') + 1),
      visibility: publicFolders.has(folder) ? 'public' : 'internal',
      exports: [],
    };
  }

  // 3. The Imports view.
  const entryFiles = new Set(entries.map((entry) => entry.file));
  const placed = new Set<string>();
  const childrenOf = (file: string): IViewNode[] => {
    const children: IViewNode[] = [];
    const seen = new Set<string>([file]);
    const pending: IEdge[] = [...(edges.get(file) ?? [])];
    while (pending.length > 0) {
      const edge = pending.shift() as IEdge;
      if (seen.has(edge.to)) {
        continue;
      }
      seen.add(edge.to);
      if (isBarrel(edge.to) && !entryFiles.has(edge.to)) {
        if (!placed.has(edge.to)) {
          placed.add(edge.to);
          children.push({
            module: fileId(edge.to),
            ...(edge.namespace === undefined ? {} : { namespace: edge.namespace }),
            children: childrenOf(edge.to),
          });
        }
      } else if (!isBarrel(edge.to)) {
        // A file that is not a barrel passes its re-exports through to its parent.
        pending.push(...(edges.get(edge.to) ?? []));
      }
    }
    return children;
  };
  const imports: IViewNode[] = entries.map((entry) => ({
    module: entry.importPath,
    children: childrenOf(entry.file),
  }));

  // 4. The Files view.
  const visibility = options.visibility ?? (project.role === 'library' ? 'public' : 'all');
  const shown = (file: string): boolean => visibility !== 'public' || publicFiles.has(file);
  const folderNode = (folder: string): IViewNode => {
    const subFolders = [...folders]
      .filter(
        (other) =>
          other !== '' &&
          folderOf(other) === folder &&
          (visibility !== 'public' || publicFolders.has(other)),
      )
      .sort();
    const folderFiles = files
      .filter((file) => folderOf(file) === folder && shown(file))
      .sort((a, b) => Number(isBarrel(b)) - Number(isBarrel(a)) || a.localeCompare(b));
    return {
      module: folderId(folder),
      children: [
        ...subFolders.map(folderNode),
        ...folderFiles.map((file) => ({ module: fileId(file), children: [] })),
      ],
    };
  };

  // 5. Canonical pages.
  const candidates = new Map<TSymbolId, ICandidate[]>();
  const add = (id: TSymbolId, candidate: ICandidate): void => {
    candidates.set(id, [...(candidates.get(id) ?? []), candidate]);
  };
  entries.forEach((entry: IEntryPoint) => {
    const depth = entry.subpath === '.' ? 0 : entry.subpath.split('/').length - 1;
    for (const exported of modules.get(entry.file)?.exports ?? []) {
      if (exported.target !== undefined) {
        add(exported.target, {
          module: entry.importPath,
          name: exported.name,
          rank: depth * 2,
          reason: 'entry',
        });
      } else if (exported.module !== undefined) {
        const target = local(exported.module);
        for (const inner of (target === undefined ? undefined : modules.get(target))?.exports ??
          []) {
          if (inner.target !== undefined) {
            add(inner.target, {
              module: entry.importPath,
              name: `${exported.name}.${inner.name}`,
              rank: depth * 2 + 1,
              reason: 'namespace',
            });
          }
        }
      }
    }
  });
  const canonical: Record<TSymbolId, ICanonicalPlace> = {};
  for (const symbol of Object.values(extraction.symbols)) {
    const file = local(fileOfId(symbol.id));
    if (symbol.parent !== undefined || file === undefined || !modules.has(file)) {
      continue;
    }
    const found = [...(candidates.get(symbol.id) ?? [])].sort((a, b) => a.rank - b.rank);
    const also = (chosen: TModuleId): IAlsoExported[] =>
      found
        .filter((candidate) => candidate.module !== chosen)
        .map(({ module, name }) => ({ module, name }));
    const configured = options.canonical?.[symbol.id];
    const tagged = symbol.doc?.blocks.find((block) => block.canonicalName === 'canonical')
      ?.reference?.importPath;
    if (configured !== undefined) {
      canonical[symbol.id] = {
        module: configured,
        name: found.find((item) => item.module === configured)?.name ?? symbol.name,
        reason: 'config',
        alsoExportedFrom: also(configured),
      };
      continue;
    }
    if (tagged !== undefined) {
      const entry = entries.find((item) => item.importPath === tagged);
      if (entry === undefined) {
        diagnostics.push({
          code: 'unknown-canonical',
          severity: 'warning',
          message: `The @canonical tag of "${symbol.name}" names "${tagged}", which is not an entry point of the project.`,
          project: project.name,
          file,
        });
      } else {
        canonical[symbol.id] = {
          module: entry.importPath,
          name: found.find((item) => item.module === entry.importPath)?.name ?? symbol.name,
          reason: 'canonical-tag',
          alsoExportedFrom: also(entry.importPath),
        };
        continue;
      }
    }
    const best = found[0];
    if (best !== undefined) {
      canonical[symbol.id] = {
        module: best.module,
        name: best.name,
        reason: best.reason,
        alsoExportedFrom: also(best.module),
      };
      continue;
    }
    let barrel: string | undefined;
    for (let folder = folderOf(file); barrel === undefined; folder = folderOf(folder)) {
      // Only a barrel that exports the symbol is a good page for it.
      barrel = files
        .filter(
          (other) =>
            folderOf(other) === folder &&
            isBarrel(other) &&
            (modules.get(other)?.exports ?? []).some((entry) => entry.target === symbol.id),
        )
        .sort()[0];
      if (folder === '') {
        break;
      }
    }
    canonical[symbol.id] =
      barrel === undefined
        ? { module: fileId(file), name: symbol.name, reason: 'file', alsoExportedFrom: [] }
        : { module: fileId(barrel), name: symbol.name, reason: 'barrel', alsoExportedFrom: [] };
  }

  // 6. Conflicts and cycles.
  diagnostics.push(...conflictsOf(project.name, modules, local), ...cyclesOf(project.name, edges));

  return {
    project: project.name,
    modules: records,
    imports,
    files: folderNode(''),
    canonical,
    diagnostics,
  };
}

/**
 * @summary Finds names that two `export *` statements of one module both export (R-04).
 * @description
 * TypeScript drops such a name from the module without an error, unless the module
 * exports it itself or names it in an `export { }`.
 * @param {string} project The project name.
 * @param {ReadonlyMap<string, IModuleExtraction>} modules The modules, by file relative to the project.
 * @param {(path: string) => string | undefined} local Turns a config-relative path into a project-relative path.
 * @returns {IWorkspaceDiagnostic[]} One problem for each dropped name.
 */
function conflictsOf(
  project: string,
  modules: ReadonlyMap<string, IModuleExtraction>,
  local: (path: string) => string | undefined,
): IWorkspaceDiagnostic[] {
  const problems: IWorkspaceDiagnostic[] = [];
  for (const [file, module] of modules) {
    const stars = module.reexports.filter(
      (reexport) => reexport.names.length === 0 && reexport.namespace === undefined,
    );
    if (stars.length < 2) {
      continue;
    }
    const explicit = new Set([
      ...module.exports.filter((entry) => entry.local).map((entry) => entry.name),
      ...module.reexports.flatMap((reexport) => reexport.names.map((name) => name.exported)),
    ]);
    const sources = new Map<string, string[]>();
    for (const star of stars) {
      const target = star.file === undefined ? undefined : local(star.file);
      for (const entry of (target === undefined ? undefined : modules.get(target))?.exports ?? []) {
        if (entry.name !== 'default') {
          sources.set(entry.name, [...(sources.get(entry.name) ?? []), star.specifier]);
        }
      }
    }
    for (const [name, from] of sources) {
      if (from.length > 1 && !explicit.has(name)) {
        problems.push({
          code: 'export-conflict',
          severity: 'warning',
          message: `"${name}" comes from more than one "export *" (${from.join(', ')}). TypeScript drops it from this module with no error. Export it by name to choose one.`,
          project,
          file,
        });
      }
    }
  }
  return problems;
}

/**
 * @summary Finds cycles of re-exports between the files of a project.
 * @param {string} project The project name.
 * @param {ReadonlyMap<string, readonly IEdge[]>} edges The re-export edges, by file.
 * @returns {IWorkspaceDiagnostic[]} One problem for each cycle.
 */
function cyclesOf(
  project: string,
  edges: ReadonlyMap<string, readonly IEdge[]>,
): IWorkspaceDiagnostic[] {
  const problems: IWorkspaceDiagnostic[] = [];
  const done = new Set<string>();
  const reported = new Set<string>();
  const visit = (file: string, path: string[]): void => {
    const index = path.indexOf(file);
    if (index >= 0) {
      const cycle = path.slice(index);
      const key = [...cycle].sort().join('|');
      if (!reported.has(key)) {
        reported.add(key);
        problems.push({
          code: 'reexport-cycle',
          severity: 'warning',
          message: `These files re-export each other in a cycle: ${[...cycle, file].join(' -> ')}.`,
          project,
          file,
        });
      }
      return;
    }
    if (done.has(file)) {
      return;
    }
    for (const edge of edges.get(file) ?? []) {
      visit(edge.to, [...path, file]);
    }
    done.add(file);
  };
  for (const file of edges.keys()) {
    visit(file, []);
  }
  return problems;
}
