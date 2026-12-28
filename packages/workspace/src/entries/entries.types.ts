/**
 * @fileoverview
 * @summary The types of the entry points.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IWorkspaceDiagnostic } from '@tsdocurator/core/model';

/**
 * @summary One entry point: a subpath of the package and the source file it maps to.
 * @public
 */
export interface IEntryPoint {
  /** The subpath as `exports` writes it, for example `.` or `./collections`. */
  readonly subpath: string;
  /** The import path that users write, for example `@fx/lib/collections`. */
  readonly importPath: string;
  /** The source file, relative to the project folder. */
  readonly file: string;
  /** The `exports` target that mapped to the file. */
  readonly target: string;
}

/**
 * @summary The result of {@linkcode resolveEntryPoints}.
 * @public
 */
export interface IEntryResult {
  /** The entry points, in the order of the `exports` map. */
  readonly entries: readonly IEntryPoint[];
  /** One `unmapped-entry` problem for each subpath that maps to no source file. */
  readonly diagnostics: readonly IWorkspaceDiagnostic[];
}
