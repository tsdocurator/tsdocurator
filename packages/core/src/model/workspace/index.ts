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

export { MODULE_KIND, PROJECT_ROLE } from './workspace.const.ts';
export type {
  IAlsoExported,
  ICanonicalPlace,
  IModuleRecord,
  IModuleTree,
  IPackageManifest,
  IProjectInfo,
  IViewNode,
  IWorkspace,
  IWorkspaceDiagnostic,
  TModuleId,
  TModuleKind,
  TProjectRole,
  TRoleSource,
  TWorkspaceDiagnosticCode,
} from './workspace.types.ts';
