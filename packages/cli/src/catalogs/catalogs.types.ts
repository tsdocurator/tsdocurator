/**
 * @fileoverview
 * @summary The types of the translation catalogs.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ICatalog } from '@tsdocurator/site';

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
