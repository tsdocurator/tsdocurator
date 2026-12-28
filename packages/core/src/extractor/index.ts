/**
 * @fileoverview
 * @summary The `@tsdocurator/core/extractor` entry point: reads a TypeScript program into the model.
 * @description
 * This barrel exports {@linkcode extractProgram} and {@linkcode evaluate}. The extractor gets
 * the TypeScript module of the project as an argument, so it works with the TypeScript
 * version of each project. `@tsdocurator/program` loads that version and makes the program.
 * @example
 * Extract a program that a tool made
 * ```ts
 * import ts from 'typescript';
 * import { extractProgram } from '@tsdocurator/core/extractor';
 *
 * const contents = extractProgram(ts, program, { projectDir: process.cwd() });
 * ```
 * @author MathAid
 */

export { evaluate } from './evaluate/index.ts';
export { extractProgram, type IExtractOptions, type TProgramContents } from './extract/index.ts';
