/**
 * @fileoverview
 * @summary Turns a loaded config into the options of `generateSite`: the theme, the header, the social links and the news.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join } from 'node:path';
import {
  type IBrandImage,
  type IBrandOptions,
  type IGenerateOptions,
  type IPlaygroundOptions,
  type ISignInOptions,
  loadNews,
  readBrandImage,
  readVersions,
} from '@tsdocurator/site';
import type { IThemeOptions } from '@tsdocurator/theme';
import { readCatalogs } from '../catalogs/index.ts';
import { isThere, readText } from '../cli.io.ts';
import type {
  IFaviconConfig,
  ILoadedConfig,
  ILogoConfig,
  IPlaygroundConfig,
  ISignInConfig,
} from '../config/config.types.ts';
import { ConfigError, configPath } from '../config/index.ts';
import type { ISiteOptions } from './site-options.types.ts';
import { isPlainAddress, landingOf, tokensOf } from './site-options.utils.ts';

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
      css = readText(path);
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
      const manifest = readText(path);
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
    handlers = readText(path);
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
    return isApp ? isThere(page) : isThere(`${page}.json`);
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
