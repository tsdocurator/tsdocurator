/**
 * @fileoverview
 * @summary The types of the packages of a workspace.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IPackageSources } from '../compile/compile.types.ts';

/**
 * @summary The packages of a workspace.
 * @public
 */
export interface IWorkspacePackages extends IPackageSources {
  /** The names of the packages. */
  readonly names: ReadonlySet<string>;
}
