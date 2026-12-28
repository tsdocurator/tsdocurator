/**
 * @fileoverview
 * @summary The types of the module tree.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TModuleId, TSymbolId } from '@tsdocurator/core/model';

/**
 * @summary The options of {@linkcode buildModuleTree}.
 * @public
 */
export interface ITreeOptions {
  /** The file names of barrels. Default: {@linkcode DEFAULT_BARRELS}. */
  readonly barrels?: readonly string[];
  /** Which modules the Files view shows. Default: `public` for a library, `all` for other roles. */
  readonly visibility?: 'public' | 'internal' | 'all';
  /** The preferred `exports` conditions. Default: `DEFAULT_CONDITIONS`. */
  readonly conditions?: readonly string[];
  /** Symbol id to module id: the page of a symbol, set in the config. */
  readonly canonical?: Readonly<Record<TSymbolId, TModuleId>>;
  /** Globs of files, relative to the project folder, that the tree leaves out. Default: {@linkcode DEFAULT_EXCLUDES}. */
  readonly exclude?: readonly string[];
}

/**
 * @summary A re-export edge between two files of the project.
 */
export interface IEdge {
  /** The file that the statement points to, relative to the project folder. */
  readonly to: string;
  /** The namespace name of `export * as name from`. */
  readonly namespace?: string;
}
