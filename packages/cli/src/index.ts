/**
 * @fileoverview
 * @summary The `@altjsdoc/cli` entry point: the library form of the CLI.
 * @description
 * `createModel` runs the whole pipeline on a workspace and returns the linked model.
 * `run` runs one command of the CLI with given streams.
 * @example
 * Make the model of a workspace
 * ```ts
 * import { createModel } from '@altjsdoc/cli';
 *
 * const model = await createModel('/repo');
 * ```
 * @author MathAid
 */

export { createModel, type ICreateModelOptions } from './model.ts';
export { run, type IOutput, type IWritable } from './run.ts';
