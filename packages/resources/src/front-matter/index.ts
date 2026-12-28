/**
 * @fileoverview
 * @summary Splits a Markdown file into its YAML front matter and its body.
 * @description
 * Front matter is a YAML block between two `---` lines at the start of the file:
 *
 * ```text
 *   ---
 *   title: Getting started
 *   type: tutorial
 *   ---
 *   # Getting started
 * ```
 *
 * The values are kept as JSON values, so they can go into the model.
 *
 * @example
 * Read the type of a resource
 * ```ts
 * splitFrontMatter(text).meta['type']; // 'tutorial'
 * ```
 * @author MathAid
 */

export { splitFrontMatter } from './front-matter.ts';
export type { IFrontMatter } from './front-matter.types.ts';
