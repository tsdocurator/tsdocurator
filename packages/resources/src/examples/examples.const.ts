/**
 * @fileoverview
 * @summary The constants of the example files.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { TExampleRuntime } from '@tsdocurator/core/model';

/**
 * @summary The runtimes that a marker can name.
 * @type {readonly TExampleRuntime[]}
 */
export const RUNTIMES: readonly TExampleRuntime[] = Object.freeze<TExampleRuntime[]>([
  'any',
  'browser',
  'none',
]);

/**
 * @summary The languages of code that can be the only source file of an example with no `file=`.
 * @type {RegExp}
 */
export const CODE_LANGUAGE = /^(?:[cm]?[jt]sx?|typescript|javascript|vue|svelte|astro|html)$/i;

/**
 * @summary Folders that hold no source: discovery does not walk them.
 * @type {RegExp}
 */
export const SKIPPED = /^(?:node_modules|dist|coverage|\..*)$/;

/**
 * @summary The name of an example file.
 * @type {RegExp}
 */
export const EXAMPLE_FILE = /^(?:EXAMPLES|.+\.example)\.(?:md|markdown)$/i;
