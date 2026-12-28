/**
 * @fileoverview
 * @summary The types of the example files of the model: the examples of `EXAMPLES.md` and `*.example.md` (milestone M8).
 * @description
 * An example file is Markdown beside the code (P-010). `@tsdocurator/resources` finds the files
 * and reads the examples in them. The site shows each one on the page of its folder. The
 * examples of `@example` tags are not here: they are in the doc comments of their symbols.
 *
 * ```text
 *   IDocModel
 *   +-- examples: IExampleFile[]      one Markdown file: path, title, intro
 *       +-- examples: IExample[]      id, title, runtime, description
 *           +-- files: IExampleSource[]   main.ts and the other files
 *           +-- output                    what the example prints
 * ```
 *
 * tsdocurator does not compile or run the code (P-032). Every path is relative to the workspace
 * root, with `/` separators (R-06).
 *
 * @example
 * The titles of the examples of a package
 * ```ts
 * (model.examples ?? [])
 *   .filter((file) => file.project === '@webkrnl/core')
 *   .flatMap((file) => file.examples.map((example) => example.title));
 * ```
 * @author MathAid
 */

export type { IExample, IExampleFile, IExampleSource, TExampleRuntime } from './examples.types.ts';
