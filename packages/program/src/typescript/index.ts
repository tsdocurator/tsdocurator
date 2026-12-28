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

export { loadTypeScript } from './typescript.ts';
export { TypeScriptLoadError } from './typescript.error.ts';
export type {
  ILoadedTypeScript,
  ILoadOptions,
  TTypeScriptLoadErrorCode,
} from './typescript.types.ts';
