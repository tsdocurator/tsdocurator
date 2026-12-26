/**
 * @fileoverview
 * @summary Reads and writes the translation catalogs of a workspace: one `<locale>.json` for each target locale.
 * @description
 * The catalogs are in the folder of `locales.catalogs` (default `i18n`), next to the config
 * file. `tsdocurator i18n extract` writes them, translators fill them, and `tsdocurator build`
 * reads them (P-019).
 *
 * ```json
 * {
 *   "locale": "fr",
 *   "ui": { "nav.tree": "Arborescence" },
 *   "content": {
 *     "sym:@fx/lib:Queue#summary": { "source": "A queue.", "hash": "3f2a…", "text": "Une file." }
 *   }
 * }
 * ```
 *
 * @example
 * Read the catalogs of the targets
 * ```ts
 * const { catalogs, warnings } = readCatalogs(loaded);
 * ```
 * @author MathAid
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ICatalog } from '@tsdocurator/site';

import { ConfigError, configPath, type ILoadedConfig } from './config.ts';

/**
 * @summary The catalogs of the targets, and the warnings for the user.
 * @public
 */
export interface IReadCatalogs {
  /** The catalogs, by target locale. A target with no file has none. */
  readonly catalogs: Readonly<Record<string, ICatalog>>;
  /** The warnings, for example a target with no catalog. */
  readonly warnings: readonly string[];
}

/**
 * @summary Returns the folder of the catalogs of a config.
 * @param {ILoadedConfig} loaded The loaded config.
 * @returns {string} The folder.
 * @public
 */
export function catalogFolder(loaded: ILoadedConfig): string {
  return configPath(loaded, loaded.config.locales?.catalogs ?? 'i18n');
}

/**
 * @summary Returns the path of the catalog of a locale.
 * @param {ILoadedConfig} loaded The loaded config.
 * @param {string} locale The locale.
 * @returns {string} The path.
 * @public
 */
export function catalogFile(loaded: ILoadedConfig, locale: string): string {
  return join(catalogFolder(loaded), `${locale}.json`);
}

/**
 * @summary Reads the catalog of one locale, or returns `undefined` when there is no file.
 * @param {ILoadedConfig} loaded The loaded config.
 * @param {string} locale The locale.
 * @returns {ICatalog | undefined} The catalog.
 * @throws {ConfigError} When the file is not a valid catalog.
 * @public
 */
export function readCatalog(loaded: ILoadedConfig, locale: string): ICatalog | undefined {
  const file = catalogFile(loaded, locale);
  if (!existsSync(file)) {
    return undefined;
  }
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new ConfigError(file, [`It cannot be read: ${(error as Error).message}`]);
  }
  const catalog = value as Partial<ICatalog> | null;
  if (catalog === null || typeof catalog !== 'object' || catalog.locale !== locale) {
    throw new ConfigError(file, [`/locale: must be "${locale}"`]);
  }
  return catalog as ICatalog;
}

/**
 * @summary Reads the catalogs of every target locale of a config.
 *
 * @description
 * A target with no catalog file still gets its pages: the UI is in its language when
 * tsdocurator has a catalog for it, and the content shows the source text with a "not
 * translated" note. The function warns about such a target.
 *
 * @example
 * Example 1: The catalogs of a build
 * ```ts
 * generateSite(model, { targets: ['fr'], catalogs: readCatalogs(loaded).catalogs });
 * ```
 *
 * @example
 * Example 2: Print the warnings
 * ```ts
 * for (const warning of readCatalogs(loaded).warnings) console.warn(warning);
 * ```
 *
 * @param {ILoadedConfig} loaded The loaded config.
 * @returns {IReadCatalogs} The catalogs and the warnings.
 *
 * @throws {ConfigError} When a catalog file is not valid.
 *
 * @public
 */
export function readCatalogs(loaded: ILoadedConfig): IReadCatalogs {
  const catalogs: Record<string, ICatalog> = {};
  const warnings: string[] = [];
  for (const locale of loaded.config.locales?.targets ?? []) {
    const catalog = readCatalog(loaded, locale);
    if (catalog === undefined) {
      warnings.push(
        `The locale ${locale} has no catalog (${catalogFile(loaded, locale)}). Run "tsdocurator i18n extract"; until then its pages show the source text.`,
      );
    } else {
      catalogs[locale] = catalog;
    }
  }
  return { catalogs, warnings };
}

/**
 * @summary Writes the catalog of a locale, with two-space indents and a new line at the end.
 * @param {ILoadedConfig} loaded The loaded config.
 * @param {ICatalog} catalog The catalog.
 * @returns {string} The path of the file.
 * @public
 */
export function writeCatalog(loaded: ILoadedConfig, catalog: ICatalog): string {
  const file = catalogFile(loaded, catalog.locale);
  mkdirSync(catalogFolder(loaded), { recursive: true });
  writeFileSync(file, `${JSON.stringify(catalog, null, 2)}\n`);
  return file;
}
