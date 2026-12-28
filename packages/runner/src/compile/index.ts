/**
 * @fileoverview
 * @summary Compiles the source files of a run into one ES module.
 * @description
 * The files of a run stay in memory: a plugin of rolldown gives them to the bundler. Every
 * package goes into the module, so the program needs no `node_modules` and no right to read
 * other files.
 *
 * ```text
 *   import './lib/queue'      another file of the run
 *   import '@webkrnl/core'    a package of the workspace, from its source
 *   import 'react'            a package of the environment, else of the workspace
 *   import 'node:fs'          stays an import, only for a server runtime
 *   import '/etc/passwd'      refused: the bundler would read the file for the program
 * ```
 * @author MathAid
 */

export { compile } from './compile.ts';
export { EXAMPLE_SCHEME, LANGUAGES } from './compile.const.ts';
export type { ICompileOptions, IPackageSources } from './compile.types.ts';
