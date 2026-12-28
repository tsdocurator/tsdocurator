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
} from './brand.ts';
export {
  generateSite,
  refreshRoot,
  type IGenerateOptions,
  type IGeneratedSite,
  type IHeaderLink,
  type INewsOptions,
  type ISourceOptions,
  type ISocialLinks,
} from './generate.ts';
export { loadNews, type ILoadedNews, type INewsItem } from './news.ts';
export { contentSources } from './extract.ts';
export {
  builtInMessages,
  commentParts,
  createTranslator,
  extractCatalog,
  resourceKey,
  sourceHash,
  type ICatalog,
  type ICommentPart,
  type IContentEntry,
  type IContentSource,
  type IExtractReport,
  type ITranslator,
  type ITranslatorOptions,
} from './i18n.ts';
export { MODULE_SCRIPTS, VENDORED_MODULES, VENDOR_FOLDER, vendorFiles } from './vendor.ts';
export { escapeAttribute, escapeHtml, escapeUrl } from './html.ts';
export type {
  IPageIcon,
  IPageParts,
  IPageRecord,
  IPageRegion,
  IRedirectRecord,
} from './page-writer.ts';
export { navFileOf, type ILandingOptions, type ISiteContext } from './pages.ts';
export { protection, publicModel, type IProtection } from './protected.ts';
export { visibleModel, type TVisibility } from './visibility.ts';
export type { ISignInOptions } from './sign-in.ts';
export {
  isPrivate,
  planSite,
  type IModuleExport,
  type IModulePage,
  type IPlanOptions,
  type ISitePlan,
  type ISymbolPage,
  type ITranslatedFile,
} from './plan.ts';
export {
  buildSearchIndex,
  packSearchIndex,
  searchIndexScript,
  type IPackedSearchIndex,
  type ISearchIndex,
  type TPackedEntry,
  type TPackedPage,
  type TSearchEntry,
} from './search.ts';
export type { IPlaygroundEnvironment, IPlaygroundOptions } from './playground.ts';
export {
  readReleases,
  RELEASES_FILE,
  releasesJson,
  sortReleases,
  type IGitHubState,
  type INpmState,
  type IRelease,
} from './releases.ts';
export { serveSite, type IRunningServer, type IServeOptions } from './serve.ts';
export { anchorFor, fileNameFor, moduleFolder, relativeUrl } from './urls.ts';
export {
  compareVersions,
  LATEST,
  latestOf,
  pagePaths,
  readVersions,
  versionFolder,
  versionKind,
  versionList,
  type IVersionEntry,
  type IVersionList,
  type IVersionRecord,
  type TVersionKind,
  type TVersionPages,
} from './versions.ts';
export { OUTPUT_MARKER, writeSite, type IWriteOptions } from './write.ts';
