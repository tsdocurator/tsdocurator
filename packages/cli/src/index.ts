/**
 * @fileoverview
 * @summary The `@tsdocurator/cli` entry point: the library form of the CLI.
 * @description
 * `createModel` runs the whole pipeline on a workspace and returns the linked model.
 * `run` runs one command of the CLI with given streams.
 * @example
 * Make the model of a workspace
 * ```ts
 * import { createModel } from '@tsdocurator/cli';
 *
 * const model = await createModel('/repo');
 * ```
 * @author MathAid
 */

export {
  CONFIG_FILES,
  ConfigError,
  configPath,
  configProblems,
  defineConfig,
  loadConfig,
  type ITsdocuratorConfig,
  type IFontsConfig,
  type IHeaderConfig,
  type ILocalesConfig,
  type IResourcesConfig,
  type IListedRelease,
  type ILoadedConfig,
  type INewsConfig,
  type IReleasesConfig,
  type ISiteConfig,
  type IThemeConfig,
  type ITokenOverrides,
  type IWorkspaceConfig,
} from './config.ts';
export {
  catalogFile,
  catalogFolder,
  readCatalog,
  readCatalogs,
  writeCatalog,
  type IReadCatalogs,
} from './catalogs.ts';
export {
  createModel,
  type ICreateModelExamples,
  type ICreateModelOptions,
  type ICreateModelResources,
} from './model.ts';
export {
  findReleases,
  releaseStatuses,
  type IFindReleasesOptions,
  type IFoundRelease,
  type IReleaseSearch,
  type IReleaseStatus,
  type TReleaseSource,
  type TReleaseState,
} from './releases.ts';
export { NPM_REGISTRY, type INpmPackage } from './release-sources.ts';
export { siteOptions, type ISiteOptions } from './site-options.ts';
export { run, type IOutput, type IWritable } from './run.ts';
