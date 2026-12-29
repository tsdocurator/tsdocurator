/**
 * @fileoverview
 * @summary The extractor: reads the symbols of one TypeScript program with its type checker.
 * @description
 * {@linkcode extractProgram} is step 4 of the pipeline.
 * It gets the TypeScript module of the project and a program that type-checked with no
 * errors, and reads every source file of the project:
 *
 * ```text
 *   source file --checker.getExportsOfModule--> exports --> symbol --> declarations
 *        |                                                     |
 *        +--> re-export statements                             +--> kind, modifiers, signatures,
 *        +--> file overview comment                                 type, members, decorators, doc
 * ```
 *
 * The extractor reads types as the source writes them. For a type that the source does
 * not write, it asks the checker. A JSDoc type in a JavaScript file counts as written.
 *
 * The module gets the `ts` module as an argument, so `@tsdocurator/core` does not depend on one
 * version of TypeScript. The package `@tsdocurator/program` loads the TypeScript of the project.
 *
 * @example
 * Extract a program
 * ```ts
 * const contents = extractProgram(ts, program, { projectDir: '/repo/packages/core' });
 * Object.keys(contents.symbols).length;
 * ```
 * @author MathAid
 */

export { extractProgram } from './extract.ts';
export type { IExtractOptions, TProgramContents } from './extract.types.ts';
