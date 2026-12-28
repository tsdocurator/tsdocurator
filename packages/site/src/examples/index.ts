/**
 * @fileoverview
 * @summary Writes the "Examples" section of a module page, from the example files of its folder (milestone M8).
 * @description
 * The plan gives each example file to a module page (`plan.examples`). The section shows the
 * files in path order, and each example as an accordion:
 *
 * ```text
 *   Examples                                     <details id="examples">
 *   +-- the state module                         one example file: title and intro
 *       +-- Render a view in any framework  [any]    <details id="example-core-views">
 *           description
 *           main.ts      the source files
 *           Output       what the example prints
 * ```
 *
 * The HTML is source code with no Run button: tsdocurator does not run examples (P-032). When the
 * config has a runner server, `data-runner`, `data-sandbox`, `data-environment` and `data-play` tell the script
 * of the playground which examples can run (see `playground.ts`). The accordions start closed on
 * a page with many examples, and a link to an example opens it.
 *
 * @example
 * Add the section to a page
 * ```ts
 * const examples = examplesSection(site, '@webkrnl/core', page.path);
 * if (examples !== undefined) parts.push(examples.html);
 * ```
 * @author MathAid
 */

export { examplesSection } from './examples.ts';
export type { IExamplesSection } from './examples.types.ts';
