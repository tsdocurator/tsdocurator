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
} from './config/index.ts';
export {
  catalogFile,
  catalogFolder,
  readCatalog,
  readCatalogs,
  writeCatalog,
  type IReadCatalogs,
} from './catalogs/index.ts';
export {
  createModel,
  type ICreateModelExamples,
  type ICreateModelOptions,
  type ICreateModelResources,
} from './model/index.ts';
export {
  findReleases,
  releaseStatuses,
  type IFindReleasesOptions,
  type IFoundRelease,
  type IReleaseSearch,
  type IReleaseStatus,
  type TReleaseSource,
  type TReleaseState,
} from './releases/index.ts';
export { NPM_REGISTRY, type INpmPackage } from './release-sources/index.ts';
export { siteOptions, type ISiteOptions } from './site-options/index.ts';
export { run } from './run/index.ts';
export type { IOutput, IWritable } from './cli.types.ts';
