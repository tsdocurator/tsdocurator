/**
 * @fileoverview
 * @summary Finds the example files of the projects and reads the examples in them.
 * @description
 * There are two kinds of example files (P-010):
 *
 * | File                | Holds                                         | Belongs to                      |
 * | ------------------- | --------------------------------------------- | ------------------------------- |
 * | `EXAMPLES.md`       | one example for each `##` heading             | the module of its folder        |
 * | `NAME.example.md`   | one example, or one for each marked `##` heading | the module `NAME` beside it  |
 *
 * The format is the format of WebKrnl. A marker after the heading gives the id and the
 * runtime, a code block with `file=` is a source file, and a `text output` block is what the
 * example prints:
 *
 * ````text
 *   # Examples: the queue                               title of the file
 *   One paragraph.                                      intro
 *   ## Take the largest value                           title of the example
 *   <!-- example id="queue/largest" runtime="any" -->   marker
 *   What the example shows.                             description
 *   ```ts file=main.ts                                  source file
 *   ```text output                                      output
 * ````
 *
 * tsdocurator does not check that the code works (A-33). It reports only what makes an example
 * hard to show or to run later: no marker, an unknown runtime, an id that two examples have,
 * and no code.
 *
 * @example
 * The examples of a workspace
 * ```ts
 * const { files } = discoverExamples('/repo', { projects: [{ name: '@fx/lib', dir: 'packages/lib' }] });
 * files.flatMap((file) => file.examples).length;
 * ```
 * @author MathAid
 */

export { discoverExamples, parseExamples } from './examples.ts';
export type {
  IDiscoverExamplesOptions,
  IExampleDiscovery,
  IExampleProblem,
  IParsedExamples,
} from './examples.types.ts';
