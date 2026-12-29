/**
 * @fileoverview
 * @summary Turns the `exports` map of a package into entry points, each mapped back to a source file (R-55).
 * @description
 * An `exports` target usually names a built file, such as `./dist/collections/index.js`. The module
 * tree needs the source file, such as `src/collections/index.ts`. This file reads the `exports` map
 * (or `main`, `module` and `types`), and picks the targets of each subpath in a fixed order of
 * conditions. Then it maps each target back to a source file:
 *
 * ```text
 *   ./dist/collections/index.js
 *     --remove the extension-->            dist/collections/index
 *     --replace outDir with rootDir-->     src/collections/index
 *     --try .ts .tsx .mts .cts .js ...-->  src/collections/index.ts   (a file of the project)
 * ```
 *
 * When `rootDir` is not set, the source root is the folder that all source files share,
 * as in TypeScript. A wildcard subpath, such as `./utils/*`, gives one entry point for each
 * source file that its pattern matches.
 *
 * @example
 * Find the entry points of a project
 * ```ts
 * const { entries, diagnostics } = resolveEntryPoints('@fx/lib', manifest, files, { rootDir: 'src', outDir: 'dist' });
 * entries.map((entry) => [entry.importPath, entry.file]);
 * // [['@fx/lib', 'src/index.ts'], ['@fx/lib/collections', 'src/collections/index.ts']]
 * ```
 * @author MathAid
 */

export { DEFAULT_CONDITIONS } from './entries.const.ts';
export { resolveEntryPoints } from './entries.ts';
export type { IEntryPoint, IEntryResult } from './entries.types.ts';
