/**
 * @fileoverview
 * @summary The types of the linked documentation model: the output of `tsdocurator json` (milestone M4).
 * @description
 * The linker turns the extractions and the module trees of a workspace into one
 * {@linkcode IDocModel}. In this model:
 *
 * - every symbol id is a **symbol reference** in the Javadoc form of section 7.1 of
 *   `docs/ARCHITECTURE.md`, at the page of the symbol, for example
 *   `@fx/lib:PriorityQueue#peek`;
 * - every file path is relative to the workspace root, with `/` separators, so the model
 *   has no absolute paths (R-06);
 * - every reference in a doc comment has a {@linkcode ILinkTarget}, or none when it is
 *   unresolved, which is also a diagnostic.
 *
 * ```text
 *   IDocModel
 *   +-- projects: IProjectModel[]      info, status, module tree, overview links
 *   +-- symbols: Record<TSymbolRef, IDocSymbol>
 *   |       +-- page, since, inheritedFrom, links (resolved)
 *   +-- resources: IResource[]         Markdown documents (M8)
 *   +-- assets: string[]                local files that the resources link to
 *   +-- examples: IExampleFile[]        the examples of EXAMPLES.md and *.example.md (M8)
 *   +-- landing: ILandingFile           the landing page of the config (M10.3)
 *   +-- diagnostics: IModelDiagnostic[]  program | doc | workspace | link | lint | resource | example
 * ```
 *
 * The JSON Schema of this model is `packages/core/schema/model.schema.json`, made from
 * these types.
 *
 * @example
 * Find the page of every class
 * ```ts
 * Object.values(model.symbols).filter((symbol) => symbol.kind === 'class').map((symbol) => symbol.page.module);
 * ```
 * @author MathAid
 */

export { DIAGNOSTIC_SOURCE, PROJECT_STATUS } from './linked.const.ts';
export type {
  IDocModel,
  IDocSymbol,
  ILinkedReference,
  ILinkProject,
  ILinkTarget,
  IModelDiagnostic,
  IPage,
  IProjectModel,
  TDiagnosticSource,
  TProjectStatus,
  TSymbolRef,
} from './linked.types.ts';
