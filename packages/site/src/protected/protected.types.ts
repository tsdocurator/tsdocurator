/**
 * @fileoverview
 * @summary The types of the public part of a model.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TModuleId, TSymbolRef } from '@tsdocurator/core/model';

/**
 * @summary What the globs of a config protect.
 * @public
 */
export interface IProtection {
  /** Tells if a file of the workspace is protected, by its path relative to the root. */
  readonly covers: (path: string) => boolean;
  /** `true` when the glob `**` protects the whole site. */
  readonly everything: boolean;
}

/**
 * @summary The ids of a model that a site does not have.
 * @internal
 */
export interface IHidden {
  /** The names of the projects. */
  readonly projects: ReadonlySet<string>;
  /** The ids of the modules. */
  readonly modules: ReadonlySet<TModuleId>;
  /** The references of the symbols, with their members. */
  readonly symbols: ReadonlySet<TSymbolRef>;
}
