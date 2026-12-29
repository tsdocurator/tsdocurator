/**
 * @fileoverview
 * @summary The types of the linked documentation model: the output of `tsdocurator json`.
 * @description
 * The linker turns the extractions and the module trees of a workspace into one
 * {@linkcode IDocModel}. In this model:
 *
 * - Every symbol id is a **symbol reference** in the Javadoc form, at the page of the symbol, for
 *   example `@fx/lib:PriorityQueue#peek`.
 * - Every file path is relative to the workspace root, with `/` separators, so the model has no
 *   absolute paths (R-06).
 * - Every reference in a doc comment has a {@linkcode ILinkTarget}. An unresolved reference has none,
 *   and it is also a diagnostic.
 *
 * ```text
 *   IDocModel
 *   +-- projects: IProjectModel[]      info, status, module tree, overview links
 *   +-- symbols: Record<TSymbolRef, IDocSymbol>
 *   |       +-- page, since, inheritedFrom, links (resolved)
 *   +-- resources: IResource[]         Markdown documents
 *   +-- assets: string[]                local files that the resources link to
 *   +-- examples: IExampleFile[]        the examples of EXAMPLES.md and *.example.md
 *   +-- landing: ILandingFile           the landing page of the config
 *   +-- diagnostics: IModelDiagnostic[]  program | doc | workspace | link | lint | resource | example
 * ```
 *
 * The JSON Schema of this model is `packages/core/schema/model.schema.json`. It comes from these
 * types.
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
