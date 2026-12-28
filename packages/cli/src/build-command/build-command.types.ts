/**
 * @fileoverview
 * @summary The types of the commands `build` and `create-app`.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IVersionRecord } from '@tsdocurator/site';

/**
 * @summary Where one build writes.
 */
export interface IBuildPlace {
  /** The folder of the pages: the output folder of a static site, or the folder of the data in a framework project. */
  readonly out: string;
  /** The framework project. Missing for a static site. */
  readonly app?: string;
  /** `true` for `create-app`: the framework project is not there yet. */
  readonly isNew: boolean;
  /** The folder of the protected pages. Missing for a site with no sign-in. */
  readonly closed?: string;
  /** The versions that the folder of the pages has now. */
  readonly versions: readonly IVersionRecord[];
}
