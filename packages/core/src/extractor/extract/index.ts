/**
 * @fileoverview
 * @summary The extractor: reads the symbols of one TypeScript program with its type checker.
 * @description
 * {@linkcode extractProgram} is step 4 of the pipeline (section 5 of `docs/ARCHITECTURE.md`).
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
 * The module gets the `ts` module as an argument, so `@tsdocurator/core` does not depend on
 * one TypeScript version: the program package loads the project's own TypeScript.
 *
 * @example
 * Extract a program
 * ```ts
 * const contents = extractProgram(ts, program, { projectDir: '/repo/packages/core' });
 * Object.keys(contents.symbols).length;
 * ```
 *
 * @see [Section 5: Pipeline](/docs/ARCHITECTURE.md)
 * @author MathAid
 */

export { extractProgram } from './extract.ts';
export type { IExtractOptions, TProgramContents } from './extract.types.ts';
