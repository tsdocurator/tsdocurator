/**
 * @fileoverview
 * @summary Loads the TypeScript of a project and checks that it has the compiler API.
 * @description
 * tsdocurator uses the project's own TypeScript (section 20 of `docs/ARCHITECTURE.md`). This
 * file finds it from the folder of the project, or from a package name or path that the
 * config gives, and loads it once.
 *
 * ```text
 *   config "typescript"? --yes--> resolve that name or path from `from`
 *          |
 *          no --> resolve "typescript" from the project folder
 *                        |
 *                        v
 *            createProgram there? --no--> TypeScriptLoadError 'no-compiler-api' (R-53)
 * ```
 *
 * TypeScript 7 (the native compiler) exports only its version from `typescript`. It has
 * no JavaScript compiler API yet, so a project that uses only TypeScript 7 names a
 * TypeScript with the API in the config, for example `@typescript/typescript6`.
 *
 * @example
 * Load the TypeScript of a project
 * ```ts
 * const { ts, version } = loadTypeScript({ from: '/repo/packages/core' });
 * ```
 *
 * @throws {TypeScriptLoadError} When no TypeScript is found or it has no compiler API.
 * @see [R-53: TypeScript 7 only](/docs/RISKS.md)
 * @author MathAid
 */

import { createRequire } from 'node:module';
import { isAbsolute, join, resolve } from 'node:path';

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

/**
 * @summary The error that {@linkcode loadTypeScript} throws.
 *
 * @description
 * The message tells the user what to change: install TypeScript in the project, or name a
 * TypeScript with the compiler API in the `typescript` key of the config.
 *
 * @example
 * Example 1: Report the error of one project and continue
 * ```ts
 * try {
 *   loadTypeScript({ from });
 * } catch (error) {
 *   if (error instanceof TypeScriptLoadError) console.warn(error.code, error.message);
 * }
 * ```
 *
 * @example
 * Example 2: The version of a TypeScript with no compiler API
 * ```ts
 * error.version; // '7.0.2'
 * ```
 *
 * @public
 */
export class TypeScriptLoadError extends Error {
  /**
   * @summary The cause of the error.
   * @type {TTypeScriptLoadErrorCode}
   */
  readonly code: TTypeScriptLoadErrorCode;

  /**
   * @summary The version of the TypeScript that was found, when one was found.
   * @type {string | undefined}
   */
  readonly version: string | undefined;

  /**
   * @summary Makes a load error.
   * @param {TTypeScriptLoadErrorCode} code The cause.
   * @param {string} message The text for the user.
   * @param {string} [version] The version that was found.
   */
  constructor(code: TTypeScriptLoadErrorCode, message: string, version?: string) {
    super(message);
    this.name = 'TypeScriptLoadError';
    this.code = code;
    this.version = version;
  }
}

/**
 * @summary The TypeScript modules loaded so far, by the path of the file.
 * @description A path loads once, so each project of a monorepo shares the module.
 * @type {Map<string, ILoadedTypeScript>}
 */
const CACHE = new Map<string, ILoadedTypeScript>();

/**
 * @summary Loads a TypeScript module and checks that it has the compiler API.
 *
 * @description
 * The function resolves `options.typescript` (default: `typescript`) from the folder
 * `options.from` with the Node module resolution, and loads it. A path that starts with
 * `.` resolves from `options.from` too. The function checks that the module has
 * `createProgram` and `getParsedCommandLineOfConfigFile`. It keeps each module, so a
 * second call for the same file returns the same object.
 *
 * The program package calls it once for each project. `runDoctor` calls it to report a
 * project that uses only TypeScript 7.
 *
 * @example
 * Example 1: The project's own TypeScript
 * ```ts
 * loadTypeScript({ from: '/repo/packages/core' }).version; // '6.0.2'
 * ```
 *
 * @example
 * Example 2: A TypeScript that the config names
 * ```ts
 * loadTypeScript({ from: '/repo', typescript: '@typescript/typescript6' });
 * ```
 *
 * @example
 * Example 3: TypeScript 7 only
 * ```ts
 * loadTypeScript({ from, typescript: '@typescript/native' });
 * // throws TypeScriptLoadError with the code 'no-compiler-api'
 * ```
 *
 * @param {ILoadOptions} options The folder to resolve from and the name or path.
 * @returns {ILoadedTypeScript} The module, its version and its path.
 *
 * @throws {TypeScriptLoadError} With `not-found` when nothing resolves, and with
 * `no-compiler-api` when the module has no compiler API.
 *
 * @public
 */
export function loadTypeScript(options: ILoadOptions): ILoadedTypeScript {
  const specifier = options.typescript ?? 'typescript';
  const require = createRequire(join(resolve(options.from), 'package.json'));
  const request =
    isAbsolute(specifier) || specifier.startsWith('.')
      ? resolve(options.from, specifier)
      : specifier;
  let path: string;
  try {
    path = require.resolve(request);
  } catch {
    throw new TypeScriptLoadError(
      'not-found',
      `No TypeScript "${specifier}" resolves from ${options.from}. Install TypeScript in the project, or set "typescript" in the tsdocurator config.`,
    );
  }
  const cached = CACHE.get(path);
  if (cached !== undefined) {
    return cached;
  }
  const module = require(path) as Partial<typeof TS>;
  const version = typeof module.version === 'string' ? module.version : 'unknown';
  if (
    typeof module.createProgram !== 'function' ||
    typeof module.getParsedCommandLineOfConfigFile !== 'function'
  ) {
    throw new TypeScriptLoadError(
      'no-compiler-api',
      `TypeScript ${version} at ${path} has no JavaScript compiler API (TypeScript 7 has none yet). Install a TypeScript with the API, for example "@typescript/typescript6", and set "typescript" in the tsdocurator config to its name.`,
      version,
    );
  }
  const loaded: ILoadedTypeScript = { ts: module as typeof TS, version, path };
  CACHE.set(path, loaded);
  return loaded;
}
