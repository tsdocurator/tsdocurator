/**
 * @fileoverview
 * @summary The types of the discovery of projects.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TProjectRole } from '@tsdocurator/core/model';
import type { IPlugin } from '@tsdocurator/core/plugin';

/**
 * @summary The options of {@linkcode discoverWorkspace}.
 * @public
 */
export interface IDiscoverOptions {
  /** Plugins with `workspace` hooks. They are asked before the built-in package managers. */
  readonly plugins?: readonly IPlugin[];
  /** Glob of project folders to role. This has precedence over every other source of a role. */
  readonly roles?: Readonly<Record<string, TProjectRole>>;
  /** Project folder to config path, both relative to the root, for projects whose config is not found. */
  readonly configs?: Readonly<Record<string, string>>;
}
