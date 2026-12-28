/**
 * @fileoverview
 * @summary The types of the TypeScript of a project.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type * as TS from 'typescript';

/**
 * @summary A TypeScript module that tsdocurator can use.
 * @public
 */
export interface ILoadedTypeScript {
  /** The TypeScript module, with its compiler API. */
  readonly ts: typeof TS;
  /** The version of TypeScript, for example `6.0.2`. */
  readonly version: string;
  /** The path of the file that was loaded. */
  readonly path: string;
}

/**
 * @summary The options of {@linkcode loadTypeScript}.
 * @public
 */
export interface ILoadOptions {
  /** The folder to resolve from: the project folder, or the folder of the tsdocurator config. */
  readonly from: string;
  /** A package name or a path of the TypeScript to use. Default: `typescript`. */
  readonly typescript?: string;
}

/**
 * @summary The code of a {@linkcode TypeScriptLoadError}.
 * @description
 * `not-found`: no TypeScript resolves from the folder. `no-compiler-api`: the module that
 * resolves has no compiler API, as with TypeScript 7 (R-53).
 * @public
 */
export type TTypeScriptLoadErrorCode = 'not-found' | 'no-compiler-api';
