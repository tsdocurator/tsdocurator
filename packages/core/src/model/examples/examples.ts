/**
 * @fileoverview
 * @summary The types of the example files of the model: the examples of `EXAMPLES.md` and `*.example.md` (milestone M8).
 * @description
 * The overview of the module is in `index.ts`.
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
