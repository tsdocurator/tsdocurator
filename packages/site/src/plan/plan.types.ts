/**
 * @fileoverview
 * @summary The types of the plan of the pages.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type {
  IDocSymbol,
  IExampleFile,
  ILinkTarget,
  IModuleRecord,
  IProjectModel,
  IResource,
  TModuleId,
  TSymbolRef,
} from '@tsdocurator/core/model';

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
