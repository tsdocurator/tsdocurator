/**
 * @fileoverview
 * @summary Loads the TypeScript of a project and checks that it has the compiler API.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { isAbsolute, resolve } from 'node:path';

import type * as TS from 'typescript';

import { loadModule, resolveModule } from '../program.io.ts';
import { TypeScriptLoadError } from './typescript.error.ts';
import type { ILoadedTypeScript, ILoadOptions } from './typescript.types.ts';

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
  const request =
    isAbsolute(specifier) || specifier.startsWith('.')
      ? resolve(options.from, specifier)
      : specifier;
  const path = resolveModule(options.from, request);
  if (path === undefined) {
    throw new TypeScriptLoadError(
      'not-found',
      `No TypeScript "${specifier}" resolves from ${options.from}. Install TypeScript in the project, or set "typescript" in the tsdocurator config.`,
    );
  }
  const cached = CACHE.get(path);
  if (cached !== undefined) {
    return cached;
  }
  const module = loadModule(path) as Partial<typeof TS>;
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
