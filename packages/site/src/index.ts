/**
 * @fileoverview
 * @summary The public entry point of `@tsdocurator/site`: the default generator of a static multi-page site.
 * @description
 * The package turns the linked model into HTML pages that work with no JavaScript, from a
 * server or from disk. Use {@linkcode generateSite} to make the files in memory,
 * {@linkcode writeSite} to write them, and {@linkcode serveSite} to read them in a browser.
 *
 * ```text
 *   IDocModel --> generateSite --> files (Map) --> writeSite --> <out>/ --> serveSite
 * ```
 *
 * @example
 * Build and serve a site
 * ```ts
 * const model = await createModel('/repo');
 * writeSite(generateSite(model, { version: '1.0.0' }).files, 'docs-out');
 * await serveSite('docs-out');
 * ```
 * @author MathAid
 */

export {
  readBrandImage,
  type IBrandFile,
  type IBrandImage,
  type IBrandOptions,
  type IBrandRecord,
} from './brand/index.ts';
export {
  generateSite,
  type IGenerateOptions,
  type IGeneratedSite,
  type IHeaderLink,
  type INewsOptions,
  type ISourceOptions,
  type ISocialLinks,
} from './generate/index.ts';
export { loadNews, type ILoadedNews, type INewsItem } from './news/index.ts';
export { contentSources } from './extract/index.ts';
export {
  builtInMessages,
  commentParts,
  createTranslator,
  extractCatalog,
  MessageError,
  resourceKey,
  sourceHash,
  type ICatalog,
  type ICommentPart,
  type IContentEntry,
  type IContentSource,
  type IExtractReport,
  type ITranslator,
  type ITranslatorOptions,
} from './i18n/index.ts';
export {
  MODULE_SCRIPTS,
  VENDORED_MODULES,
  VendorError,
  VENDOR_FOLDER,
  vendorFiles,
  type TVendorProblem,
} from './vendor/index.ts';
export { escapeAttribute, escapeHtml, escapeUrl } from './html/index.ts';
export type {
  IPageIcon,
  IPageParts,
  IPageRecord,
  IPageRegion,
  IRedirectRecord,
} from './page-writer/index.ts';
export { navFileOf } from './page-context/index.ts';
export { refreshRoot } from './root-files/index.ts';
export type { ILandingOptions, ISiteContext } from './site.types.ts';
export { protection, publicModel, type IProtection } from './protected/index.ts';
export { visibleModel, type TVisibility } from './visibility/index.ts';
export type { ISignInOptions } from './sign-in/index.ts';
export {
  isPrivate,
  planSite,
  type IModuleExport,
  type IModulePage,
  type IPlanOptions,
  type ISitePlan,
  type ISymbolPage,
  type ITranslatedFile,
} from './plan/index.ts';
export {
  buildSearchIndex,
  packSearchIndex,
  searchIndexScript,
  type IPackedSearchIndex,
  type ISearchIndex,
  type TPackedEntry,
  type TPackedPage,
  type TSearchEntry,
} from './search/index.ts';
export type { IPlaygroundEnvironment, IPlaygroundOptions } from './playground/index.ts';
export {
  readReleases,
  RELEASES_FILE,
  releasesJson,
  sortReleases,
  type IGitHubState,
  type INpmState,
  type IRelease,
} from './releases/index.ts';
export { serveSite, type IRunningServer, type IServeOptions } from './serve/index.ts';
export { anchorFor, fileNameFor, moduleFolder, relativeUrl } from './urls/index.ts';
export {
  compareVersions,
  LATEST,
  latestOf,
  pagePaths,
  readVersions,
  VERSION_KIND,
  versionFolder,
  versionKind,
  versionList,
  type IVersionEntry,
  type IVersionList,
  type IVersionRecord,
  type TVersionKind,
  type TVersionPages,
} from './versions/index.ts';
export {
  OUTPUT_MARKER,
  OutputFolderError,
  writeSite,
  type IWriteOptions,
  type TOutputProblem,
} from './write/index.ts';
