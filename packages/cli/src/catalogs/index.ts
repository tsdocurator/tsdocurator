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

export { catalogFile, catalogFolder, readCatalog, readCatalogs, writeCatalog } from './catalogs.ts';
export type { IReadCatalogs } from './catalogs.types.ts';
