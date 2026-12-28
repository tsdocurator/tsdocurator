/**
 * @fileoverview
 * @summary The types of the workspace and the module tree: projects, roles, entry points, views and canonical places.
 * @description
 * Milestone M3 adds the workspace layer of the model (section 6 of `docs/ARCHITECTURE.md`):
 *
 * ```text
 *   IWorkspace                       IModuleTree (one for each project)
 *   +-- manager: 'pnpm'              +-- modules: Record<TModuleId, IModuleRecord>
 *   +-- projects: IProjectInfo[]     +-- imports: IViewNode[]   entry points --> barrels
 *       +-- dir, role, config        +-- files: IViewNode       folders --> files
 *       +-- manifest                 +-- canonical: Record<TSymbolId, ICanonicalPlace>
 * ```
 *
 * The module records hold the data. The two views hold only the structure, because one
 * barrel can stand in both views with other children in each.
 *
 * @example
 * List the entry points of a project
 * ```ts
 * tree.imports.map((node) => tree.modules[node.module]?.importPath);
 * ```
 * @author MathAid
 */

import type { IDocComment } from '../doctree/types.ts';
import type { IExportEntry, TJsonValue, TSymbolId } from './types.ts';

/**
 * @summary The id of a module record.
 * @description
 * An entry point has its import path as id, for example `@scope/pkg/collections`. A
 * file has the package name and its path in the project, for example
 * `@scope/pkg/src/text/index.ts`. A folder has the same form with a `/` at the end.
 * @public
 */
export type TModuleId = string;

/**
 * @summary The role of a project in the workspace (P-012).
 * @description
 * `library`: documented by its public API. `application`: documented by its source
 * folders. `tool`: like an application, with CLI commands after alpha. `ignored`: not
 * documented.
 * @public
 */
export type TProjectRole = 'library' | 'application' | 'tool' | 'ignored';

/**
 * @summary Where the role of a project came from.
 * @description
 * In order of precedence: `config` (the `workspace.roles` key), `plugin` (a workspace
 * plugin, such as the Nx `projectType`), `folder` (the folder convention) and `manifest`
 * (hints in `package.json`).
 * @public
 */
export type TRoleSource = 'config' | 'plugin' | 'folder' | 'manifest';

/**
 * @summary The parts of `package.json` that tsdocurator reads.
 * @public
 */
export interface IPackageManifest {
  /** The package name. */
  readonly name?: string;
  /** The package version. */
  readonly version?: string;
  /** The package description. */
  readonly description?: string;
  /** `true` for a package that is not published. */
  readonly private?: boolean;
  /** The `exports` map, as written. */
  readonly exports?: TJsonValue;
  /** The `main` entry point. */
  readonly main?: string;
  /** The `module` entry point. */
  readonly module?: string;
  /** The `types` (or `typings`) entry point. */
  readonly types?: string;
  /** The `bin` field, as written. */
  readonly bin?: TJsonValue;
}

/**
 * @summary One project of the workspace: a package and its config.
 * @public
 */
export interface IProjectInfo {
  /** The package name, or the name of the folder when the package has none. */
  readonly name: string;
  /** The folder of the project, relative to the workspace root, with `/` separators. Empty for the root. */
  readonly dir: string;
  /** The role of the project. */
  readonly role: TProjectRole;
  /** Where the role came from. */
  readonly roleSource: TRoleSource;
  /** The `tsconfig.json` or `jsconfig.json` of the project, relative to the workspace root. Several projects can share one config. */
  readonly config?: string;
  /** The parts of `package.json` that tsdocurator reads. */
  readonly manifest: IPackageManifest;
}

/**
 * @summary The code of a workspace or module tree problem.
 * @description
 * | Code               | Problem                                                                 |
 * | ------------------ | ----------------------------------------------------------------------- |
 * | `no-manifest`      | A workspace folder has no readable `package.json`                       |
 * | `no-config`        | No `tsconfig.json` or `jsconfig.json` covers the project                 |
 * | `pnp-resolution`   | Yarn Plug'n'Play: imports between packages may not resolve (R-03)      |
 * | `unmapped-entry`   | An `exports` target does not map back to a source file (R-55)          |
 * | `no-entry-points`  | A library has no entry point                                            |
 * | `export-conflict`  | Two `export *` export the same name, and TypeScript drops it (R-04)     |
 * | `reexport-cycle`   | Files re-export each other in a cycle                                   |
 * | `unknown-canonical`| A `@canonical` tag names an import path that is not an entry point     |
 * @public
 */
export type TWorkspaceDiagnosticCode =
  | 'no-manifest'
  | 'no-config'
  | 'pnp-resolution'
  | 'unmapped-entry'
  | 'no-entry-points'
  | 'export-conflict'
  | 'reexport-cycle'
  | 'unknown-canonical';

/**
 * @summary A problem in the workspace or in a module tree.
 * @public
 */
export interface IWorkspaceDiagnostic {
  /** The kind of problem. */
  readonly code: TWorkspaceDiagnosticCode;
  /** `error` when tsdocurator cannot document a part, `warning` when the result is still usable. */
  readonly severity: 'error' | 'warning';
  /** The text for the user. */
  readonly message: string;
  /** The name of the project, when the problem belongs to one. */
  readonly project?: string;
  /** The file, relative to the project folder, when the problem belongs to one. */
  readonly file?: string;
}

/**
 * @summary The projects of a workspace and the package manager that defines them.
 * @public
 */
export interface IWorkspace {
  /** The root folder of the workspace, as an absolute path with `/` separators. */
  readonly root: string;
  /** The package manager or the plugin that found the projects, for example `pnpm`. */
  readonly manager: string;
  /** The projects, in the order of their folders. */
  readonly projects: readonly IProjectInfo[];
  /** The problems found while reading the workspace. */
  readonly diagnostics: readonly IWorkspaceDiagnostic[];
}

/**
 * @summary The kind of a module record.
 * @description
 * `entry`: a public entry point of `exports`. `barrel`: a file that re-exports other
 * files. `file`: any other source file. `directory`: a folder with no barrel.
 * @public
 */
export type TModuleKind = 'entry' | 'barrel' | 'file' | 'directory';

/**
 * @summary One module of a project: an entry point, a barrel, a file or a folder.
 * @public
 */
export interface IModuleRecord {
  /** The id of the record. */
  readonly id: TModuleId;
  /** The kind of the record. */
  readonly kind: TModuleKind;
  /** The name to show: the import path of an entry point, the name of a file or a folder. */
  readonly name: string;
  /** The import path that users write, for an entry point. */
  readonly importPath?: string;
  /** The source file, relative to the project folder. A folder has none. */
  readonly file?: string;
  /** `public` when an entry point reaches the module, else `internal`. */
  readonly visibility: 'public' | 'internal';
  /** The names that the module exports. A folder has none. */
  readonly exports: readonly IExportEntry[];
  /** The file overview of the module, when it has one. */
  readonly doc?: IDocComment;
}

/**
 * @summary One node of a view: a module and its children in that view.
 * @public
 */
export interface IViewNode {
  /** The id of the module record. */
  readonly module: TModuleId;
  /** The namespace name, for a barrel that its parent exports with `export * as name`. */
  readonly namespace?: string;
  /** The children, in order. */
  readonly children: readonly IViewNode[];
}

/**
 * @summary Another place that exports a symbol.
 * @public
 */
export interface IAlsoExported {
  /** The id of the module. */
  readonly module: TModuleId;
  /** The name there, for example `limit` for `clamp`, or `text.padStart` for a namespace export. */
  readonly name: string;
}

/**
 * @summary The page of a symbol: the module where it is documented, and the other places that export it.
 * @public
 */
export interface ICanonicalPlace {
  /** The id of the module of the page. */
  readonly module: TModuleId;
  /** The name of the symbol in that module. */
  readonly name: string;
  /** Why this module was chosen. */
  readonly reason: 'entry' | 'namespace' | 'canonical-tag' | 'config' | 'barrel' | 'file';
  /** The other modules that export the symbol, with their names. */
  readonly alsoExportedFrom: readonly IAlsoExported[];
}

/**
 * @summary The module tree of one project: its modules, its two views and the page of each symbol.
 * @public
 */
export interface IModuleTree {
  /** The name of the project. */
  readonly project: string;
  /** The module records, by id. */
  readonly modules: Readonly<Record<TModuleId, IModuleRecord>>;
  /** The Imports view: the entry points and the barrels each one reaches. */
  readonly imports: readonly IViewNode[];
  /** The Files view: the root folder of the project and everything under it. */
  readonly files: IViewNode;
  /** The page of each top-level symbol of the project, by symbol id. */
  readonly canonical: Readonly<Record<TSymbolId, ICanonicalPlace>>;
  /** The problems found while building the tree. */
  readonly diagnostics: readonly IWorkspaceDiagnostic[];
}
