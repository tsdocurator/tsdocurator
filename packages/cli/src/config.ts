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

import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { TProjectRole } from '@tsdocurator/core/model';
import type { IHeaderLink, ISocialLinks } from '@tsdocurator/site';
import type { IAccent } from '@tsdocurator/theme';
import Ajv from 'ajv';
import { parse as parseYaml } from 'yaml';

/**
 * @summary The options of the workspace: project roles and project configs.
 * @public
 */
export interface IWorkspaceConfig {
  /** The role of the project folders that match a glob, for example `{ "examples/*": "ignored" }`. It wins over every other source of a role. */
  readonly roles?: Readonly<Record<string, TProjectRole>>;
  /** The tsconfig or jsconfig of a project folder, both relative to the workspace root, for a project whose config is not found. */
  readonly configs?: Readonly<Record<string, string>>;
}

/**
 * @summary The resources of the site: Markdown documents and READMEs (M8).
 * @public
 */
export interface IResourcesConfig {
  /** The folders of Markdown documents, relative to the workspace root. Default: `["docs"]`. */
  readonly folders?: readonly string[];
  /** Adds the README of the root and of each project. Default: `true`. */
  readonly readme?: boolean;
  /** Globs of Markdown files to leave out, relative to the workspace root, for example `docs/drafts/**`. */
  readonly exclude?: readonly string[];
}

/**
 * @summary The example files of the site: `EXAMPLES.md` and `*.example.md` beside the code (M8).
 * @public
 */
export interface IExamplesConfig {
  /** Globs of example files to leave out, relative to the workspace root, for example `packages/lab/**`. */
  readonly exclude?: readonly string[];
}

/**
 * @summary The packages of some example files (P-009).
 * @public
 */
export interface IEnvironmentConfig {
  /** The `package.json` of the environment, relative to the config file. The site has a copy of it, so it is public. */
  readonly manifest: string;
  /** Globs of the example files that use it, relative to the workspace root. Default: every example file. */
  readonly files?: readonly string[];
}

/**
 * @summary The options of the playground (P-009, P-017).
 * @public
 */
export interface IPlaygroundConfig {
  /**
   * The address of the runner server, for example `wss://run.example.com`. Use `ws://127.0.0.1:4280` for a server that each reader starts on their computer.
   * @pattern ^(wss?|https?)://[^/?#@]+([/?#]|$)
   */
  readonly server: string;
  /**
   * The address of the sandbox page, for example `https://docs-sandbox.example.net/`. It must be on another origin than the docs, and that origin has no other use. `web` examples then have storage. Use `http://sandbox.localhost:4280/` for the reference server on the computer of the reader. Default: none.
   * @pattern ^https?://[^/?#@]+(/[^?#]*)?$
   */
  readonly sandbox?: string;
  /**
   * The runtimes that a reader can choose, the first one selected. `web` runs in the page. Default: `["node", "web"]`.
   * @minItems 1
   */
  readonly runtimes?: readonly string[];
  /** The packages of the examples. The first one that matches a file is used. Default: the packages of the server. */
  readonly environments?: readonly IEnvironmentConfig[];
}

/**
 * @summary The fonts of the site: the style sheet that loads them, and the family of each role.
 * @public
 */
export interface IFontsConfig {
  /** The URL of a font style sheet, or `false` for no font link (system fonts, or faces in `theme.css`). Default: Google Fonts. */
  readonly stylesheet?: string | false;
  /** The font family of headings. Default: Instrument Serif. */
  readonly heading?: string;
  /** The font family of body text. Default: Wire One. */
  readonly body?: string;
  /** The font family of code. Default: JetBrains Mono. */
  readonly code?: string;
}

/**
 * @summary Token values that replace the values of the default theme, by mode.
 * @public
 */
export interface ITokenOverrides {
  /** The values of the light theme, by token name, for example `{ "color.primary": "#7a3db8" }`. */
  readonly base?: Readonly<Record<string, string>>;
  /** The values of the dark theme. */
  readonly dark?: Readonly<Record<string, string>>;
  /** The values of the light high-contrast theme. */
  readonly contrast?: Readonly<Record<string, string>>;
  /** The values of the dark high-contrast theme. */
  readonly darkContrast?: Readonly<Record<string, string>>;
}

/**
 * @summary The options of the design system.
 * @public
 */
export interface IThemeConfig {
  /** The fonts, or `false` for no font link and the default families. */
  readonly fonts?: IFontsConfig | false;
  /** Token values that replace the values of the default theme. A token name must exist in the theme. */
  readonly tokens?: ITokenOverrides;
  /** The accents that a reader can pick in the Appearance panel, by name (lower case). Default: six accents. */
  readonly accents?: Readonly<Record<string, IAccent>>;
  /** A folder with one `<name>.svg` file for every icon name. It replaces the default icons. */
  readonly icons?: string;
  /** SVG files that replace single icons, by icon name. */
  readonly iconOverrides?: Readonly<Record<string, string>>;
  /** A CSS file to add after the theme. Its rules win over the theme. */
  readonly css?: string;
}

/**
 * @summary The header of the site.
 * @public
 */
export interface IHeaderConfig {
  /** The links of the header, such as a store or a blog. */
  readonly links?: readonly IHeaderLink[];
}

/**
 * @summary The news of the site.
 * @public
 */
export interface INewsConfig {
  /** The address or the file of the feed: JSON, Markdown with front matter, or an HTML fragment. A web address is also loaded again in the browser. */
  readonly feed: string;
  /**
   * The number of entries to show.
   * @minimum 1
   */
  readonly count?: number;
}

/**
 * @summary The languages of the site.
 * @public
 */
export interface ILocalesConfig {
  /** The source locale: the language of the code and the comments, and the first locale of the site. Default: `en`. */
  readonly source?: string;
  /** The other locales of the site, such as `["fr", "ar"]`. Each gets its own pages. Default: none. */
  readonly targets?: readonly string[];
  /** The folder of the translation catalogs, one `<locale>.json` for each target. Default: `i18n`. */
  readonly catalogs?: string;
}

/**
 * @summary The logo of the site.
 * @public
 */
export interface ILogoConfig {
  /** The image, relative to this file: SVG, PNG, WebP, AVIF, GIF or JPEG. */
  readonly file: string;
  /** The image for the dark themes, relative to this file. Default: `file`. */
  readonly dark?: string;
  /** Shows the title of the site beside the logo. Use `false` for a logo that has the name in it. Screen readers always get the title. Default: `true`. */
  readonly title?: boolean;
}

/**
 * @summary The favicon of the site, with an image for a system with light and with dark colors.
 * @public
 */
export interface IFaviconConfig {
  /** The image, relative to this file: SVG, PNG or ICO. */
  readonly file: string;
  /** The image for a system with dark colors, relative to this file. Default: `file`. */
  readonly dark?: string;
}

/**
 * @summary The options of the generated site.
 * @public
 */
export interface ISiteConfig {
  /** The logo in the header: an image, relative to this file, or an object with an image for each theme. Default: the first letter of the title. */
  readonly logo?: string | ILogoConfig;
  /** The icon in the tabs of a browser: an SVG, PNG or ICO image, relative to this file, or an object with an image for light and for dark colors. It follows the system, because a tab has the colors of the system and not of the page. Default: none. */
  readonly favicon?: string | IFaviconConfig;
  /**
   * The web address of a line of the source, for links to your repository. `{file}` is the path from the workspace root, `{line}` the line, and `{commit}` the commit of the build, such as `https://github.com/owner/name/blob/{commit}/{file}#L{line}`. Default: none, and a page shows the path with no link.
   * @pattern ^https?://[^\s]*\{file\}[^\s]*$
   */
  readonly source?: string;
  /** The header of the site. */
  readonly header?: IHeaderConfig;
  /** The social links of the floating pill. */
  readonly social?: ISocialLinks;
  /** The news feed. */
  readonly news?: INewsConfig;
}

/**
 * @summary A past release that the config names, for a release with no tag.
 * @public
 */
export interface IListedRelease {
  /** The version, for example `1.0.0`. It is the folder of its docs. */
  readonly version: string;
  /** The tag, the branch or the hash of its commit. */
  readonly ref: string;
  /**
   * The date of the release, `YYYY-MM-DD`. Default: the date on npm, else the date of the tag.
   * @pattern ^\d{4}-\d{2}-\d{2}$
   */
  readonly date?: string;
}

/**
 * @summary The past releases that `tsdocurator releases` finds, and the ones whose docs it builds.
 * @public
 */
export interface IReleasesConfig {
  /** Releases to build always, with their commits. Use it for a release that has no tag. */
  readonly list?: readonly IListedRelease[];
  /**
   * The forms of a release tag. `{version}` is the version, and `{name}` the name of a package. Default: `v{version}`, `{version}` and `{name}@{version}`.
   */
  readonly tags?: readonly string[];
  /** The npm registry, or `false` to not ask it. Default: `publishConfig.registry` of each package, else `https://registry.npmjs.org`. */
  readonly registry?: string | false;
  /** The GitHub repository, such as `owner/name`, or `false` to not ask GitHub. Default: `repository` in the root package.json, else the remote `origin`. */
  readonly github?: string | false;
  /** Builds the newest release of each major, minor or patch version. `patch` is every release. Default: `minor`. */
  readonly newestOf?: 'major' | 'minor' | 'patch';
  /** Builds prereleases too, such as `2.0.0-rc.1`. Default: `false`. */
  readonly prereleases?: boolean;
  /**
   * The versions to build, as comparisons that must all be true, for example `>=1.2.0 <3.0.0`. Default: every version.
   * @pattern ^\s*(>=|<=|>|<|=)\s*v?\d[^\s<>=]*(\s+(>=|<=|>|<|=)\s*v?\d[^\s<>=]*)*\s*$
   */
  readonly range?: string;
  /** Versions to never build, such as a release that no longer installs. */
  readonly exclude?: readonly string[];
  /**
   * The most releases to have docs for, the newest first. Default: no limit.
   * @minimum 1
   */
  readonly limit?: number;
  /** The names of environment variables that the install of a release gets, such as the token of a private registry. Default: none. */
  readonly env?: readonly string[];
}

/**
 * @summary The landing page of the site: the first page of each version and language.
 * @public
 */
export interface ILandingConfig {
  /** A Markdown file or an HTML file, relative to this file, such as `docs/landing.md`. `docs/landing.fr.md` is its French text. Default: the README of the root. */
  readonly file?: string;
  /** `page`: the page is between the sidebar and the rail. `wide`: the page takes the whole width. Default: `wide` for an HTML file, else `page`. */
  readonly layout?: 'page' | 'wide';
  /** Shows the table of the packages under the landing page. Default: `true`. */
  readonly packages?: boolean;
}

/**
 * @summary The sign-in of a site with protected pages.
 * @public
 */
export interface ISignInConfig {
  /**
   * Globs of the protected files, relative to the workspace root, such as `packages/secret/**` or `docs/internal/**`. `**` protects the whole site.
   * @minItems 1
   */
  readonly protect: readonly string[];
  /** An ES module with the handlers of `createAuth` of `@webkrnl/security`, relative to this file. It runs in the browser, so it holds no secret, and it imports no other file. */
  readonly handlers: string;
  /**
   * The address of the content server, such as `https://docs-content.example.com/`, or a path on the server of the site, such as `/protected/`.
   * @pattern ^(https?://[^/?#@]+)?/[^?#]*$|^https?://[^/?#@]+$
   */
  readonly content: string;
  /** `password`: a dialog asks for the name and the password. `none`: the button calls the handlers, for the sign-in page of another server. Default: `none`. */
  readonly form?: 'password' | 'none';
  /** The folder of the protected pages, for the content server, relative to this file. Never put it on a public web server. Default: the output folder with `-protected` at its end. */
  readonly out?: string;
}

/**
 * @summary The tsdocurator config of a workspace, in `tsdocurator.config.{ts,mts,mjs,js,json,yaml,yml}`.
 * @public
 */
export interface ITsdocuratorConfig {
  /** The JSON Schema of this file, for editor completion. */
  readonly $schema?: string;
  /** The title of the site. Default: the name in the root package.json, else "Documentation". */
  readonly title?: string;
  /** The output folder of `tsdocurator build`. Default: `docs-out`. */
  readonly out?: string;
  /** The version of the documented code, and its folder in the site. Default: the version that the published packages share. Packages with more than one version need this option or `versionPackage`, or the site is "current". */
  readonly version?: string;
  /** `public`: only what a user of a library can import from its entry points, with no `@internal` symbol. `all`: also the symbols that only the package itself uses. Default: `all`. */
  readonly visibility?: 'public' | 'all';
  /** The package whose version is the version of the site, for a workspace whose packages have their own versions. Default: the packages that are published, when they share one version. */
  readonly versionPackage?: string;
  /**
   * The channel of the build, such as `canary` or `next`: one folder that each build of the channel replaces. Default: none, and each version keeps its folder.
   * @pattern ^[A-Za-z][A-Za-z0-9_-]*$
   */
  readonly channel?: string;
  /** The languages of the site and the translation catalogs (P-019). */
  readonly locales?: ILocalesConfig;
  /** The text of the footer. Default: "Made with tsdocurator." */
  readonly footer?: string;
  /** A package name or path of the TypeScript to use. Default: the TypeScript of each project. */
  readonly typescript?: string;
  /**
   * The number of worker threads that read projects. 0 reads them in one thread.
   * @minimum 0
   */
  readonly workers?: number;
  /** The options of the workspace. */
  readonly workspace?: IWorkspaceConfig;
  /** The resources: READMEs and Markdown documents. */
  readonly resources?: IResourcesConfig;
  /** The example files beside the code, or `false` for none. */
  readonly examples?: IExamplesConfig | false;
  /** The runner server that runs the examples. With none, the examples are source code only. */
  readonly playground?: IPlaygroundConfig;
  /** The options of the design system. */
  readonly theme?: IThemeConfig;
  /** The options of the generated site. */
  readonly site?: ISiteConfig;
  /** The landing page: a Markdown file, an HTML file, or `false` for only the title and the packages. Default: the README of the root. */
  readonly landing?: string | false | ILandingConfig;
  /** The sign-in and the protected files. Default: none, and every page is public. */
  readonly signIn?: ISignInConfig;
  /** The past releases, for `tsdocurator releases`. */
  readonly releases?: IReleasesConfig;
}

/**
 * @summary A config that the loader read, with where it came from.
 * @public
 */
export interface ILoadedConfig {
  /** The config. Empty when the workspace has no config file. */
  readonly config: ITsdocuratorConfig;
  /** The path of the config file, when there is one. */
  readonly file?: string;
  /** The folder that relative paths of the config start from. */
  readonly dir: string;
}

/**
 * @summary The names of a config file, in the order the loader looks for them.
 * @type {readonly string[]}
 * @public
 */
export const CONFIG_FILES: readonly string[] = [
  'tsdocurator.config.ts',
  'tsdocurator.config.mts',
  'tsdocurator.config.mjs',
  'tsdocurator.config.js',
  'tsdocurator.config.json',
  'tsdocurator.config.yaml',
  'tsdocurator.config.yml',
];

/**
 * @summary Returns a config as it is, with its type, for editor completion in a TypeScript or JavaScript config file.
 *
 * @description
 * The function does nothing at run time. Its type gives completion and hover docs for
 * every option. The loader still checks the config against the schema.
 *
 * @example
 * Example 1: A config with a news feed
 * ```ts
 * export default defineConfig({ site: { news: { feed: 'docs/news.md', count: 3 } } });
 * ```
 *
 * @example
 * Example 2: A brand accent
 * ```ts
 * export default defineConfig({ theme: { tokens: { base: { 'color.primary': '#7a3db8' } } } });
 * ```
 *
 * @param {ITsdocuratorConfig} config The config.
 * @returns {ITsdocuratorConfig} The same config.
 *
 * @public
 */
export function defineConfig(config: ITsdocuratorConfig): ITsdocuratorConfig {
  return config;
}

/**
 * @summary An error in a config file: it cannot be read, or it breaks the schema.
 * @public
 */
export class ConfigError extends Error {
  /** The path of the config file. */
  readonly file: string;

  /** The problems, one line each, such as `/theme/fonts: must be object`. */
  readonly problems: readonly string[];

  /**
   * @summary Makes the error.
   * @param {string} file The path of the config file.
   * @param {readonly string[]} problems The problems.
   */
  constructor(file: string, problems: readonly string[]) {
    super(
      `The config ${file} has problems:\n${problems.map((problem) => `  ${problem}`).join('\n')}`,
    );
    this.name = 'ConfigError';
    this.file = file;
    this.problems = problems;
  }
}

/**
 * @summary The validator of the config schema, made on first use.
 * @type {((value: unknown) => string[]) | undefined}
 */
let validator: ((value: unknown) => string[]) | undefined;

/**
 * @summary Checks a value against the config schema.
 * @param {unknown} value The value.
 * @returns {string[]} The problems, as `path: message`. Empty when the value is valid.
 * @public
 */
export function configProblems(value: unknown): string[] {
  if (validator === undefined) {
    const schema: object = JSON.parse(
      readFileSync(new URL('../schema/config.schema.json', import.meta.url), 'utf8'),
    );
    const ajv = new Ajv.default({ allErrors: true, strict: false });
    const validate = ajv.compile(schema);
    validator = (input) =>
      validate(input)
        ? []
        : (validate.errors ?? []).map((error) => {
            const extra =
              error.keyword === 'additionalProperties'
                ? ` "${String((error.params as Readonly<Record<string, unknown>>)['additionalProperty'])}"`
                : '';
            return `${error.instancePath === '' ? '/' : error.instancePath}: ${error.message ?? 'is not valid'}${extra}`;
          });
  }
  return validator(value);
}

/**
 * @summary Reads a config file of any supported format.
 * @param {string} file The path of the file.
 * @returns {Promise<unknown>} The value in the file.
 * @throws {ConfigError} When the file cannot be read or parsed.
 */
async function readConfigFile(file: string): Promise<unknown> {
  try {
    if (/\.(ts|mts|mjs|js)$/.test(file)) {
      const module = (await import(pathToFileURL(file).href)) as {
        /** The config as the default export. */
        readonly default?: unknown;
        /** The config as a named export. */
        readonly config?: unknown;
      };
      return module.default ?? module.config;
    }
    // A byte order mark at the start is not part of the JSON or the YAML.
    const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    return /\.ya?ml$/.test(file) ? parseYaml(text) : JSON.parse(text);
  } catch (error) {
    throw new ConfigError(file, [`It cannot be read: ${(error as Error).message}`]);
  }
}

/**
 * @summary Finds, reads and checks the config of a workspace.
 *
 * @description
 * With `file`, the function reads that file. Without it, it reads the first file of
 * {@linkcode CONFIG_FILES} in the workspace root. A workspace with no config file gets an
 * empty config. The function checks the config against the schema and throws a
 * {@linkcode ConfigError} with every problem when it breaks it.
 *
 * A TypeScript config runs through the type stripping of Node.js, so it can use only
 * syntax that Node.js can strip (no `enum`, no `namespace`).
 *
 * @example
 * Example 1: The config of a workspace
 * ```ts
 * const { config, file } = await loadConfig('/repo');
 * ```
 *
 * @example
 * Example 2: A config file named on the command line
 * ```ts
 * await loadConfig('/repo', 'configs/docs.yaml');
 * ```
 *
 * @param {string} root The workspace root.
 * @param {string} [file] The path of the config file, relative to the current folder.
 * @returns {Promise<ILoadedConfig>} The config, its file and the folder of its paths.
 *
 * @throws {ConfigError} When the file is missing, cannot be read, or breaks the schema.
 *
 * @public
 */
export async function loadConfig(root: string, file?: string): Promise<ILoadedConfig> {
  const path =
    file === undefined
      ? CONFIG_FILES.map((name) => join(resolve(root), name)).find((each) => existsSync(each))
      : resolve(file);
  if (path === undefined) {
    return { config: {}, dir: resolve(root) };
  }
  if (!existsSync(path)) {
    throw new ConfigError(path, ['The file does not exist.']);
  }
  const value = (await readConfigFile(path)) ?? {};
  const problems = configProblems(value);
  if (problems.length > 0) {
    throw new ConfigError(path, problems);
  }
  return { config: value as ITsdocuratorConfig, file: path, dir: dirname(path) };
}

/**
 * @summary Resolves a path of a config against the folder of the config file.
 * @param {ILoadedConfig} loaded The loaded config.
 * @param {string} path The path, relative or absolute.
 * @returns {string} The absolute path.
 * @public
 */
export function configPath(loaded: ILoadedConfig, path: string): string {
  return isAbsolute(path) ? path : resolve(loaded.dir, path);
}
