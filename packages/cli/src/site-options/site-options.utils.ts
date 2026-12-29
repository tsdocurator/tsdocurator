/**
 * @fileoverview
 * @summary The helpers of the options of the site.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { isAbsolute, relative, sep } from 'node:path';

import { protection, type ILandingOptions } from '@tsdocurator/site';
import { DOCS_TOKENS, type ITokenSet } from '@tsdocurator/theme';

import type { ILoadedConfig } from '../config/config.types.ts';
import { ConfigError, configPath } from '../config/index.ts';
import { MODES } from './site-options.const.ts';

/**
 * @summary Makes the token set of a config: the default set, with the token values and the font families of the config.
 * @param {ILoadedConfig} loaded The loaded config.
 * @returns {ITokenSet} The token set.
 * @throws {ConfigError} When the config names a token that the theme does not have.
 */
export function tokensOf(loaded: ILoadedConfig): ITokenSet {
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
export function isPlainAddress(address: string): boolean {
  return /^(?:ws|http):$/.test(new URL(address).protocol) && !isLoopback(address);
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
export function landingOf(loaded: ILoadedConfig): ILandingOptions | undefined {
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
 * @throws {ConfigError} When one folder is in the other one, because a web server then gives the
 * protected pages to everybody.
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
 * @description
 * The notes of the releases are content. So a site that is all protected keeps them with the
 * protected pages.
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
