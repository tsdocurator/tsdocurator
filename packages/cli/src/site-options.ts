/**
 * @fileoverview
 * @summary Turns a loaded config into the options of `generateSite`: the theme, the header, the social links and the news.
 * @description
 * The config file uses the names of the user (section 19 of `docs/ARCHITECTURE.md`). The
 * generator and the theme use their own option shapes. This file maps one to the other:
 *
 * | Config                      | Generator option                                       |
 * | --------------------------- | ------------------------------------------------------ |
 * | `theme.fonts.stylesheet`    | `theme.fonts` (URL, or `false` for no link)            |
 * | `theme.fonts.heading` …     | the tokens `font.family.heading`, `.body`, `.code`     |
 * | `theme.tokens`              | `theme.tokens`: the default token set with the values  |
 * | `theme.icons`, `iconOverrides`, `css` | paths from the config folder; `css` is read |
 * | `site.header.links`, `site.social` | `headerLinks`, `social`                         |
 * | `site.news.feed`            | `news`: the entries that `loadNews` reads now          |
 * | `site.logo`, `site.favicon` | `brand`, with the size and the hash of each image       |
 * | `site.source`               | `source`; the build adds the commit                    |
 * | `playground`                | `playground`, with the text of each `package.json`     |
 * | `landing`                   | `landing`: the file itself is in the model             |
 * | `signIn`                    | `signIn`, with the text of the handlers                |
 *
 * @example
 * Make the generator options of a config
 * ```ts
 * const { options, warnings } = await siteOptions(await loadConfig('/repo'));
 * ```
 * @author MathAid
 */

import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';

import {
  loadNews,
  protection,
  readBrandImage,
  readVersions,
  type IBrandImage,
  type IBrandOptions,
  type IGenerateOptions,
  type ILandingOptions,
  type IPlaygroundOptions,
  type ISignInOptions,
} from '@tsdocurator/site';
import { DOCS_TOKENS, type ITokenSet, type IThemeOptions } from '@tsdocurator/theme';

import { readCatalogs } from './catalogs.ts';
import {
  ConfigError,
  configPath,
  type IFaviconConfig,
  type ILoadedConfig,
  type ILogoConfig,
  type IPlaygroundConfig,
  type ISignInConfig,
} from './config.ts';

/**
 * @summary The generator options of a config, and the warnings for the user.
 * @public
 */
export interface ISiteOptions {
  /** The options of `generateSite` that the config sets. */
  readonly options: IGenerateOptions;
  /** The warnings, for example a news feed that cannot be read. */
  readonly warnings: readonly string[];
}

/**
 * @summary The token modes of the config and of a token set.
 * @type {ReadonlyArray<'dark' | 'contrast' | 'darkContrast'>}
 */
const MODES: ReadonlyArray<'dark' | 'contrast' | 'darkContrast'> = [
  'dark',
  'contrast',
  'darkContrast',
];

/**
 * @summary Makes the token set of a config: the default set, with the token values and the font families of the config.
 * @param {ILoadedConfig} loaded The loaded config.
 * @returns {ITokenSet} The token set.
 * @throws {ConfigError} When the config names a token that the theme does not have.
 */
function tokensOf(loaded: ILoadedConfig): ITokenSet {
  const theme = loaded.config.theme ?? {};
  const overrides = theme.tokens ?? {};
  const unknown = [
    ...Object.keys(overrides.base ?? {}).map((name) => ['base', name] as const),
    ...MODES.flatMap((mode) =>
      Object.keys(overrides[mode] ?? {}).map((name) => [mode, name] as const),
    ),
  ].filter(([, name]) => !Object.hasOwn(DOCS_TOKENS.base, name));
  if (unknown.length > 0) {
    throw new ConfigError(
      loaded.file ?? loaded.dir,
      unknown.map(([mode, name]) => `/theme/tokens/${mode}: the theme has no token "${name}"`),
    );
  }
  const fonts = theme.fonts === false || theme.fonts === undefined ? {} : theme.fonts;
  const families: Record<string, string> = {};
  if (fonts.heading !== undefined) {
    families['font.family.heading'] = fonts.heading;
  }
  if (fonts.body !== undefined) {
    families['font.family.body'] = fonts.body;
    families['font.family.sans'] = fonts.body;
  }
  if (fonts.code !== undefined) {
    families['font.family.code'] = fonts.code;
    families['font.family.mono'] = fonts.code;
  }
  const modes = DOCS_TOKENS.modes ?? {};
  return {
    base: { ...DOCS_TOKENS.base, ...families, ...overrides.base },
    modes: {
      ...modes,
      dark: { ...modes.dark, ...overrides.dark },
      contrast: { ...modes.contrast, ...overrides.contrast },
      darkContrast: { ...modes.darkContrast, ...overrides.darkContrast },
    },
  };
}

/**
 * @summary Makes the theme options of a config.
 * @param {ILoadedConfig} loaded The loaded config.
 * @returns {IThemeOptions} The theme options.
 * @throws {ConfigError} When a token is unknown or the CSS file cannot be read.
 */
function themeOf(loaded: ILoadedConfig): IThemeOptions {
  const theme = loaded.config.theme ?? {};
  const stylesheet = theme.fonts === false ? false : theme.fonts?.stylesheet;
  let css: string | undefined;
  if (theme.css !== undefined) {
    const path = configPath(loaded, theme.css);
    try {
      css = readFileSync(path, 'utf8');
    } catch (error) {
      throw new ConfigError(loaded.file ?? loaded.dir, [
        `/theme/css: the file ${path} cannot be read: ${(error as Error).message}`,
      ]);
    }
  }
  return {
    tokens: tokensOf(loaded),
    ...(stylesheet === undefined ? {} : { fonts: stylesheet }),
    ...(theme.accents === undefined ? {} : { accents: theme.accents }),
    ...(theme.icons === undefined ? {} : { icons: configPath(loaded, theme.icons) }),
    ...(theme.iconOverrides === undefined
      ? {}
      : {
          iconOverrides: Object.fromEntries(
            Object.entries(theme.iconOverrides).map(([name, path]) => [
              name,
              configPath(loaded, path),
            ]),
          ),
        }),
    ...(css === undefined ? {} : { css }),
  };
}

/**
 * @summary Returns whether an address leads to this computer: `localhost`, a name under it, or a loopback address.
 * @param {string} address The address.
 * @returns {boolean} `true` for this computer.
 * @internal
 */
export function isLoopback(address: string): boolean {
  return /^(?:(?:.+\.)?localhost|127(?:\.\d+){3}|\[::1\])$/.test(new URL(address).hostname);
}

/**
 * @summary Returns whether an address has no encryption, and leads to another computer. A browser refuses it on a page with https.
 * @param {string} address The address.
 * @returns {boolean} `true` for `ws:` or `http:` to another computer.
 */
function isPlainAddress(address: string): boolean {
  return /^(?:ws|http):$/.test(new URL(address).protocol) && !isLoopback(address);
}

/**
 * @summary Makes the options of the playground, with the text of each manifest.
 * @param {ILoadedConfig} loaded The loaded config.
 * @param {IPlaygroundConfig} playground The options of the config.
 * @param {string[]} warnings Gets a warning about an address that a published page cannot use.
 * @returns {IPlaygroundOptions} The options.
 * @throws {ConfigError} When a manifest cannot be read, or is not a JSON object.
 */
function playgroundOf(
  loaded: ILoadedConfig,
  playground: IPlaygroundConfig,
  warnings: string[],
): IPlaygroundOptions {
  if (isPlainAddress(playground.server)) {
    warnings.push(
      `playground.server: a page on https cannot connect to ${playground.server}. Use wss: or https:.`,
    );
  }
  if (playground.sandbox !== undefined && isPlainAddress(playground.sandbox)) {
    warnings.push(
      `playground.sandbox: a page on https cannot show ${playground.sandbox}, and its programs do not get every kind of storage. Use https:.`,
    );
  }
  const environments = (playground.environments ?? []).map((environment, index) => {
    const path = configPath(loaded, environment.manifest);
    try {
      const manifest = readFileSync(path, 'utf8');
      const value: unknown = JSON.parse(manifest.replace(/^\uFEFF/, ''));
      if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        throw new TypeError('it is not a JSON object');
      }
      return {
        manifest,
        ...(environment.files === undefined ? {} : { files: environment.files }),
      };
    } catch (error) {
      throw new ConfigError(loaded.file ?? loaded.dir, [
        `/playground/environments/${index}/manifest: the file ${path} cannot be used: ${(error as Error).message}`,
      ]);
    }
  });
  return {
    server: playground.server,
    ...(playground.sandbox === undefined ? {} : { sandbox: playground.sandbox }),
    ...(playground.runtimes === undefined ? {} : { runtimes: playground.runtimes }),
    environments,
  };
}

/**
 * @summary Returns the landing page of a config, as an absolute path.
 * @param {ILoadedConfig} loaded The loaded config.
 * @returns {string | undefined} The path, or `undefined` when the config names no file.
 * @internal
 */
export function landingFile(loaded: ILoadedConfig): string | undefined {
  const { landing } = loaded.config;
  const file = typeof landing === 'object' ? landing.file : landing;
  return file === undefined || file === false ? undefined : configPath(loaded, file);
}

/**
 * @summary Makes the options of the landing page.
 * @param {ILoadedConfig} loaded The loaded config.
 * @returns {ILandingOptions | undefined} The options, or `undefined` for the defaults.
 */
function landingOf(loaded: ILoadedConfig): ILandingOptions | undefined {
  const { landing } = loaded.config;
  if (landing === undefined || typeof landing === 'string') {
    return undefined;
  }
  return landing === false
    ? { readme: false }
    : {
        ...(landing.layout === undefined ? {} : { layout: landing.layout }),
        ...(landing.packages === undefined ? {} : { packages: landing.packages }),
      };
}

/**
 * @summary Makes the options of the logo and the favicon.
 * @param {ILoadedConfig} loaded The loaded config.
 * @returns {IBrandOptions | undefined} The options, or `undefined` when the config names no image.
 * @throws {ConfigError} When a file is not an image, or cannot be read.
 */
function brandOf(loaded: ILoadedConfig): IBrandOptions | undefined {
  const { logo, favicon } = loaded.config.site ?? {};
  const image = (path: string, place: string): IBrandImage => {
    const file = configPath(loaded, path);
    try {
      return readBrandImage(file);
    } catch (error) {
      throw new ConfigError(loaded.file ?? loaded.dir, [
        `${place}: the image ${file} cannot be used: ${(error as Error).message}`,
      ]);
    }
  };
  const main: ILogoConfig | undefined = typeof logo === 'string' ? { file: logo } : logo;
  const icon: IFaviconConfig | undefined =
    typeof favicon === 'string' ? { file: favicon } : favicon;
  return main === undefined && icon === undefined
    ? undefined
    : {
        ...(main === undefined
          ? {}
          : {
              logo: image(main.file, typeof logo === 'string' ? '/site/logo' : '/site/logo/file'),
            }),
        ...(main?.dark === undefined ? {} : { logoDark: image(main.dark, '/site/logo/dark') }),
        ...(main?.title === undefined ? {} : { showsTitle: main.title }),
        ...(icon === undefined
          ? {}
          : {
              favicon: image(
                icon.file,
                typeof favicon === 'string' ? '/site/favicon' : '/site/favicon/file',
              ),
            }),
        ...(icon?.dark === undefined
          ? {}
          : { faviconDark: image(icon.dark, '/site/favicon/dark') }),
      };
}

/**
 * @summary Makes the options of the sign-in, with the text of the handlers.
 * @param {ILoadedConfig} loaded The loaded config.
 * @param {ISignInConfig} signIn The options of the config.
 * @param {string[]} warnings Gets a warning about a setup that cannot work, or that is not safe.
 * @returns {ISignInOptions} The options.
 * @throws {ConfigError} When the file of the handlers cannot be read.
 */
function signInOf(
  loaded: ILoadedConfig,
  signIn: ISignInConfig,
  warnings: string[],
): ISignInOptions {
  const path = configPath(loaded, signIn.handlers);
  let handlers: string;
  try {
    handlers = readFileSync(path, 'utf8');
  } catch (error) {
    throw new ConfigError(loaded.file ?? loaded.dir, [
      `/signIn/handlers: the file ${path} cannot be read: ${(error as Error).message}`,
    ]);
  }
  if (/^https?:/i.test(signIn.content) && isPlainAddress(signIn.content)) {
    warnings.push(
      `signIn.content: ${signIn.content} has no encryption, so other people can read the tokens and the pages. Use https:.`,
    );
  }
  if (/^\s*(?:import|export)\b[^'"`;]*\bfrom\s*['"]|^\s*import\s*['"]/m.test(handlers)) {
    warnings.push(
      'signIn.handlers: the module imports another file, and the site does not have that file. Put the code in one module.',
    );
  }
  if (!/\brestore\b/.test(handlers)) {
    warnings.push(
      'signIn.handlers: the module has no "restore", so a reader must sign in again on each page. The tokens stay in the memory of one page.',
    );
  }
  return {
    protect: signIn.protect,
    content: signIn.content,
    handlers,
    ...(signIn.form === undefined ? {} : { form: signIn.form }),
  };
}

/**
 * @summary Returns the folder of the protected pages: `signIn.out`, or the folder of the site with `-protected` at its end.
 *
 * @example
 * Example 1: The default
 * ```ts
 * protectedFolder({ config: { signIn }, dir: '/repo' }, '/repo/docs-out'); // '/repo/docs-out-protected'
 * ```
 *
 * @example
 * Example 2: A site with no sign-in
 * ```ts
 * protectedFolder({ config: {}, dir: '/repo' }, '/repo/docs-out'); // undefined
 * ```
 *
 * @param {ILoadedConfig} loaded The loaded config.
 * @param {string} out The output folder of a static site, or the folder of a framework project, as an absolute path. All of it can be on a public web server.
 * @returns {string | undefined} The absolute path, or `undefined` for a site with no sign-in.
 * @throws {ConfigError} When one folder is in the other one, because a web server would give the protected pages to everybody.
 * @internal
 */
export function protectedFolder(loaded: ILoadedConfig, out: string): string | undefined {
  const { signIn } = loaded.config;
  if (signIn === undefined) {
    return undefined;
  }
  const folder = signIn.out === undefined ? `${out}-protected` : configPath(loaded, signIn.out);
  const isInside = (inner: string, outer: string): boolean => {
    const path = relative(outer, inner);
    return path === '' || (path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path));
  };
  if (isInside(folder, out) || isInside(out, folder)) {
    throw new ConfigError(loaded.file ?? loaded.dir, [
      `/signIn/out: the folder ${folder} and the folder ${out} must not be one in the other. A web server of the site would give the protected pages to everybody.`,
    ]);
  }
  return folder;
}

/**
 * @summary Returns the folder that keeps the facts of the past releases, `releases.json`.
 * @description The notes of the releases are content. So a site that is all protected keeps them with the protected pages.
 * @param {ILoadedConfig} loaded The loaded config.
 * @param {string} out The folder of the public pages, as an absolute path.
 * @param {string} [closed] The folder of the protected pages, from {@linkcode protectedFolder}.
 * @returns {string} The absolute path.
 * @internal
 */
export function factsFolder(loaded: ILoadedConfig, out: string, closed?: string): string {
  return closed !== undefined && protection(loaded.config.signIn?.protect ?? []).everything
    ? closed
    : out;
}

/**
 * @summary Tells if the folder of the protected pages has the pages of another kind of site.
 * @description A static site and a framework project of the same config can have the same `signIn.out`. Each build would remove the pages of the other one.
 * @param {string} closed The folder of the protected pages.
 * @param {boolean} isApp `true` for the build of a framework project.
 * @returns {boolean} `true` when the folder has HTML documents and the build writes records, or the other way.
 * @internal
 */
export function hasOtherPages(closed: string, isApp: boolean): boolean {
  return readVersions(closed).some(({ folder, locales }) => {
    const page = join(closed, folder, locales[0] ?? '', 'index.html');
    return isApp ? existsSync(page) : existsSync(`${page}.json`);
  });
}

/**
 * @summary Makes the options of `generateSite` from a loaded config.
 *
 * @description
 * The function maps the theme, the header links, the social links, the footer, the locales
 * and the title of the config (see the table of this file). It reads the news feed now,
 * so the pages have the entries with no script. A feed that cannot be read gives a warning
 * and no news. The version and the output folder stay with the caller, because the command
 * line can override them.
 *
 * @example
 * Example 1: Build with the config of a workspace
 * ```ts
 * const { options } = await siteOptions(await loadConfig(root));
 * generateSite(model, { ...options, version: '1.0.0' });
 * ```
 *
 * @example
 * Example 2: Print the warnings
 * ```ts
 * for (const warning of (await siteOptions(loaded)).warnings) console.warn(warning);
 * ```
 *
 * @param {ILoadedConfig} loaded The loaded config.
 * @returns {Promise<ISiteOptions>} The options and the warnings.
 *
 * @throws {ConfigError} When a token is unknown, or when the CSS file or the handlers of the sign-in cannot be read.
 *
 * @public
 */
export async function siteOptions(loaded: ILoadedConfig): Promise<ISiteOptions> {
  const config = loaded.config;
  const site = config.site ?? {};
  const { catalogs, warnings: catalogWarnings } = readCatalogs(loaded);
  const warnings: string[] = [...catalogWarnings];
  let news: IGenerateOptions['news'];
  if (site.news !== undefined) {
    const remote = /^https?:/i.test(site.news.feed);
    const source = remote ? site.news.feed : configPath(loaded, site.news.feed);
    const loadedNews = await loadNews(source);
    if (loadedNews.warning !== undefined) {
      warnings.push(loadedNews.warning);
    }
    news = {
      ...(remote ? { url: site.news.feed } : {}),
      items: loadedNews.items,
      ...(site.news.count === undefined ? {} : { count: site.news.count }),
    };
  }
  const landing = landingOf(loaded);
  const brand = brandOf(loaded);
  return {
    options: {
      theme: themeOf(loaded),
      ...(config.title === undefined ? {} : { title: config.title }),
      ...(config.visibility === undefined ? {} : { visibility: config.visibility }),
      ...(config.locales?.source === undefined ? {} : { locale: config.locales.source }),
      ...(config.locales?.targets === undefined
        ? {}
        : { targets: config.locales.targets, catalogs }),
      ...(config.footer === undefined ? {} : { footer: config.footer }),
      ...(site.header?.links === undefined ? {} : { headerLinks: site.header.links }),
      ...(site.social === undefined ? {} : { social: site.social }),
      ...(news === undefined ? {} : { news }),
      ...(brand === undefined ? {} : { brand }),
      ...(site.source === undefined ? {} : { source: { url: site.source } }),
      ...(config.playground === undefined
        ? {}
        : { playground: playgroundOf(loaded, config.playground, warnings) }),
      ...(landing === undefined ? {} : { landing }),
      ...(config.signIn === undefined ? {} : { signIn: signInOf(loaded, config.signIn, warnings) }),
    },
    warnings,
  };
}
