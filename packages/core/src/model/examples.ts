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

/**
 * @summary Where an example runs, from its marker.
 * @description
 * `any`: in a server runtime and in a browser. `browser`: it needs the DOM or another browser
 * API. `none`: it is only for reading, for example because it needs a server.
 * @public
 */
export type TExampleRuntime = 'any' | 'browser' | 'none';

/**
 * @summary One source file of an example.
 * @public
 */
export interface IExampleSource {
  /** The path in the sandbox, such as `main.ts`. */
  readonly name: string;
  /** The language of the code block, such as `ts`. */
  readonly language: string;
  /** The code. */
  readonly code: string;
}

/**
 * @summary One example of an example file.
 * @public
 */
export interface IExample {
  /** The id of the marker, such as `core/views`, else the path of the file and the title. Unique in the model. */
  readonly id: string;
  /** The title, in Markdown. */
  readonly title: string;
  /** The runtime of the marker. Default: `any`. */
  readonly runtime: TExampleRuntime;
  /** The Markdown before the code. */
  readonly description: string;
  /** The source files. The first is the entry point, `main.ts` in the WebKrnl format. */
  readonly files: readonly IExampleSource[];
  /** The text that the example prints, when the file has it. */
  readonly output?: string;
  /** The Markdown after the first code block, when there is any. */
  readonly notes?: string;
  /** The line of the title in the file, from 1. */
  readonly line: number;
}

/**
 * @summary One example file: an `EXAMPLES.md` of a folder, or a `*.example.md` beside a module.
 * @public
 */
export interface IExampleFile {
  /** The file, relative to the workspace root, for example `packages/core/src/EXAMPLES.md`. */
  readonly path: string;
  /** The project whose folder has the file. */
  readonly project: string;
  /** The title, in Markdown: the first `#` heading, else the name of the folder. */
  readonly title: string;
  /** The Markdown between the title and the first example. Empty when there is none. */
  readonly intro: string;
  /** The examples, in order. */
  readonly examples: readonly IExample[];
}
