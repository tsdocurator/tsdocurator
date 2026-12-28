/**
 * @fileoverview
 * @summary The tsdocurator config file: its types, `defineConfig`, and the loader for JSON, YAML, TypeScript and JavaScript.
 * @description
 * A workspace keeps its options in one file at its root (P-018, section 19 of
 * `docs/ARCHITECTURE.md`). The loader looks for these names, in this order:
 *
 * ```text
 *   tsdocurator.config.ts   tsdocurator.config.mts   tsdocurator.config.mjs   tsdocurator.config.js
 *   tsdocurator.config.json tsdocurator.config.yaml  tsdocurator.config.yml
 * ```
 *
 * The JSON Schema of the file (`schema/config.schema.json` of this package) is generated
 * from {@linkcode ITsdocuratorConfig} by `scripts/build-schemas.ts`, so the types and the
 * schema cannot drift. The loader checks every config against the schema, so a typo in a
 * key is an error with its path, not an option that does nothing.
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

export {
  CONFIG_FILES,
  ConfigError,
  configPath,
  configProblems,
  defineConfig,
  loadConfig,
  type IEnvironmentConfig,
  type IExamplesConfig,
  type IFaviconConfig,
  type IFontsConfig,
  type IHeaderConfig,
  type ILandingConfig,
  type IListedRelease,
  type ILoadedConfig,
  type ILocalesConfig,
  type ILogoConfig,
  type INewsConfig,
  type IPlaygroundConfig,
  type IReleasesConfig,
  type IResourcesConfig,
  type ISignInConfig,
  type ISiteConfig,
  type IThemeConfig,
  type ITokenOverrides,
  type ITsdocuratorConfig,
  type IWorkspaceConfig,
} from './config.ts';
