/**
 * @fileoverview
 * @summary The types of the options of the site.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IGenerateOptions } from '@tsdocurator/site';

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
