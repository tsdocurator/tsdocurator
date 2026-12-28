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

import type { IExampleFile } from './examples.ts';
import type { ILandingFile, IResource } from './resources.ts';
import type { IProjectExtraction, ITypeData } from './types.ts';
import type { IModuleTree, IProjectInfo, TModuleId } from './workspace.ts';

/**
 * @summary The id of a symbol in the linked model: a reference in the Javadoc form, such as `@fx/lib:PriorityQueue#peek`.
 * @public
 */
export type TSymbolRef = string;

/**
 * @summary What a reference in a doc comment points to.
 * @description Exactly one of `ref`, `module`, `url` and `external` is set.
 * @public
 */
export interface ILinkTarget {
  /** A symbol of the workspace. */
  readonly ref?: TSymbolRef;
  /** A module of the workspace, for a reference such as `@fx/lib:`. */
  readonly module?: TModuleId;
  /** A web address. */
  readonly url?: string;
  /** The package path of a declaration outside the workspace, for example `typescript/lib/lib.es5.d.ts`. */
  readonly external?: string;
  /** The position of the overload that the parameter list or the overload number picks, from 0. */
  readonly signature?: number;
}

/**
 * @summary One reference in a doc comment, with its place and its target.
 * @public
 */
export interface ILinkedReference {
  /** The source offset of the tag, which is also the `range.start` of the tag node in the comment tree. */
  readonly at: number;
  /** The file of the comment, relative to the workspace root. */
  readonly file: string;
  /** The line of the tag, from 1. */
  readonly line: number;
  /** The column of the tag, from 1. */
  readonly column: number;
  /** The reference as written. */
  readonly text: string;
  /** The target. Not there when the reference is unresolved. */
  readonly target?: ILinkTarget;
  /** `checker` when the TypeScript checker resolved the reference, `linker` when the linker did. */
  readonly resolvedBy?: 'checker' | 'linker';
}

/**
 * @summary The page of a symbol: its module and its name there.
 * @public
 */
export interface IPage {
  /** The id of the module of the page. */
  readonly module: TModuleId;
  /** The name of the symbol in that module, for example `limit` or `text.padStart`. */
  readonly name: string;
  /** Why this module was chosen. Members have the reason of their top-level symbol. */
  readonly reason: 'entry' | 'namespace' | 'canonical-tag' | 'config' | 'barrel' | 'file';
}

/**
 * @summary One symbol of the linked model.
 *
 * @description
 * The symbol has the members of {@linkcode ITypeData}, with these changes: `id`,
 * `parent`, `members`, decorator targets and type reference targets hold symbol references
 * (`TSymbolRef`), and file paths are relative to the workspace root. `links` holds the
 * resolved references of the doc comments, `page` the page of the symbol, `since` the text
 * of its `@since` tag, and `inheritedFrom` the symbol that its doc comes from with
 * `{@inheritDoc}`, or by the Javadoc rule for an override with no doc.
 *
 * @example
 * Example 1: The link targets of a symbol
 * ```ts
 * model.symbols['@fx/lib:PriorityQueue']?.links.map((link) => link.target?.ref);
 * ```
 *
 * @example
 * Example 2: Symbols new in a version
 * ```ts
 * Object.values(model.symbols).filter((symbol) => symbol.since === '1.2.0');
 * ```
 *
 * @public
 */
export interface IDocSymbol extends Omit<ITypeData, 'links'> {
  /** The project that documents the symbol. */
  readonly project: string;
  /** The page of the symbol. */
  readonly page: IPage;
  /** The text of the `@since` tag, when there is one. */
  readonly since?: string;
  /** The symbol that the doc comment comes from, when it is inherited. */
  readonly inheritedFrom?: TSymbolRef;
  /** The references of the doc comments, with their targets. */
  readonly links: readonly ILinkedReference[];
}

/**
 * @summary One project of the linked model.
 * @public
 */
export interface IProjectModel {
  /** The project, as discovery found it. */
  readonly info: IProjectInfo;
  /** `documented`, `failed` (compile errors or no usable TypeScript), or `skipped` (ignored role or no config). */
  readonly status: 'documented' | 'failed' | 'skipped';
  /** The TypeScript version that read the project, when it was read. */
  readonly typescriptVersion?: string;
  /** The module tree, with symbol references in place of provisional ids, for a documented project. */
  readonly tree?: IModuleTree;
  /** The references of the file overviews, by module id. */
  readonly moduleLinks?: Readonly<Record<TModuleId, readonly ILinkedReference[]>>;
}

/**
 * @summary Where a model diagnostic comes from.
 * @description
 * `program`: compile errors. `doc`: the comment parser. `workspace`: discovery and module
 * trees. `link`: the linker. `lint`: the lint rules. `resource`: the resources and their
 * links. `example`: the example files, their format and their links.
 * @public
 */
export type TDiagnosticSource =
  'program' | 'doc' | 'workspace' | 'link' | 'lint' | 'resource' | 'example';

/**
 * @summary One problem of the whole build, in one shape for all sources.
 * @public
 */
export interface IModelDiagnostic {
  /** Where the problem comes from. */
  readonly source: TDiagnosticSource;
  /** The code of the problem, for example `unresolved-link` or `TS2322`. */
  readonly code: string;
  /** `error`, `warning`, or `info` for a suggestion. */
  readonly severity: 'error' | 'warning' | 'info';
  /** The text for the user. */
  readonly message: string;
  /** The project, when the problem belongs to one. */
  readonly project?: string;
  /** The file, relative to the workspace root. */
  readonly file?: string;
  /** The line, from 1. */
  readonly line?: number;
  /** The column, from 1. */
  readonly column?: number;
}

/**
 * @summary The linked documentation model of a workspace: the output of `tsdocurator json`.
 * @public
 */
export interface IDocModel {
  /** The version of the model schema, for example `0.1.0`. */
  readonly schemaVersion: string;
  /** The package manager or tool that found the projects. */
  readonly manager: string;
  /** The projects, in the order of discovery. */
  readonly projects: readonly IProjectModel[];
  /** The symbols of all documented projects, by symbol reference. */
  readonly symbols: Readonly<Record<TSymbolRef, IDocSymbol>>;
  /** The resources: READMEs and the Markdown files of the resource folders, in path order. */
  readonly resources?: readonly IResource[];
  /** The local files that the resources link to, such as images, relative to the workspace root. The site copies them. */
  readonly assets?: readonly string[];
  /** The files of examples beside the code: `EXAMPLES.md` and `*.example.md`, in path order. */
  readonly examples?: readonly IExampleFile[];
  /** The landing page, when the config names one. */
  readonly landing?: ILandingFile;
  /** The problems of the build, in the order they were found. */
  readonly diagnostics: readonly IModelDiagnostic[];
}

/**
 * @summary The input of the linker for one project.
 * @public
 */
export interface ILinkProject {
  /** The project, as discovery found it. */
  readonly info: IProjectInfo;
  /** The extraction of the config of the project, when it was read. Projects that share a config share the extraction. */
  readonly extraction?: IProjectExtraction;
  /** The module tree, for a documented project. */
  readonly tree?: IModuleTree;
}
