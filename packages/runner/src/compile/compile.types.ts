/**
 * @fileoverview
 * @summary The types of the compiler of examples.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ISourceFile } from '@tsdocurator/runner-protocol';

/**
 * @summary Where the packages of a run come from.
 * @public
 */
export interface IPackageSources {
  /** The source file of each import path of the workspace, for example `@webkrnl/core/testing`. */
  readonly entries: ReadonlyMap<string, string>;
  /** The folders to look for other packages in, in order. Each one is the start of the search for `node_modules`. */
  readonly folders: readonly string[];
}

/**
 * @summary The options of {@linkcode compile}.
 * @public
 */
export interface ICompileOptions {
  /** The source files. */
  readonly files: readonly ISourceFile[];
  /** The name of the first file. */
  readonly entry: string;
  /** `browser` for a page, else `node`. */
  readonly platform: 'node' | 'browser';
  /** Where the packages come from. */
  readonly packages: IPackageSources;
}

/**
 * @summary A problem of the bundler. Only the parts that this module reads.
 */
export interface IBundleLog {
  /** The text. */
  readonly message?: string;
  /** The module. */
  readonly id?: string;
  /** The position. */
  readonly loc?: IBundleLocation;
}

/**
 * @summary The position of a problem of the bundler.
 */
export interface IBundleLocation {
  /** The module. */
  readonly file?: string;
  /** The line, from 1. */
  readonly line: number;
  /** The column, from 0. */
  readonly column: number;
}
