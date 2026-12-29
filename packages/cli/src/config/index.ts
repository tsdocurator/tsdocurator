/**
 * @fileoverview
 * @summary The tsdocurator config file: its types, `defineConfig`, and the loader for JSON, YAML, TypeScript and JavaScript.
 * @description
 * A workspace keeps its options in one file at its root (P-018). The loader tries these names, in
 * this order:
 *
 * ```text
 *   tsdocurator.config.ts   tsdocurator.config.mts   tsdocurator.config.mjs   tsdocurator.config.js
 *   tsdocurator.config.json tsdocurator.config.yaml  tsdocurator.config.yml
 * ```
 *
 * The JSON Schema of the file (`schema/config.schema.json` of this package) comes from
 * {@linkcode ITsdocuratorConfig}. The script `scripts/build-schemas.ts` makes it, so the types and
 * the schema are always equal. The loader checks every config against the schema, so a typo in a
 * key is an error with its path.
 *
 * Editor completion:
 *
 * | Format | How                                                                                   |
 * | ------ | ------------------------------------------------------------------------------------- |
 * | JSON   | `"$schema": "./node_modules/@tsdocurator/cli/schema/config.schema.json"`                 |
 * | YAML   | `# yaml-language-server: $schema=./node_modules/@tsdocurator/cli/schema/config.schema.json` |
 * | TS/JS  | `export default defineConfig({ ... })`                                                |
 *
 * Paths in the config are relative to the folder of the config file.
 *
 * @example
 * A TypeScript config
 * ```ts
 * import { defineConfig } from '@tsdocurator/cli';
 *
 * export default defineConfig({ title: 'Strata', site: { news: { feed: 'https://example.com/news.json' } } });
 * ```
 * @author MathAid
 */

export { CONFIG_FILES } from './config.const.ts';
export { ConfigError } from './config.error.ts';
export { configPath, configProblems, defineConfig, loadConfig } from './config.ts';
export type {
  IEnvironmentConfig,
  IExamplesConfig,
  IFaviconConfig,
  IFontsConfig,
  IHeaderConfig,
  ILandingConfig,
  IListedRelease,
  ILoadedConfig,
  ILocalesConfig,
  ILogoConfig,
  INewsConfig,
  IPlaygroundConfig,
  IReleasesConfig,
  IResourcesConfig,
  ISignInConfig,
  ISiteConfig,
  IThemeConfig,
  ITokenOverrides,
  ITsdocuratorConfig,
  IWorkspaceConfig,
} from './config.types.ts';
