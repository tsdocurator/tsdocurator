/**
 * @fileoverview
 * @summary The constants of the compiler of examples.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The languages that the compiler reads, by file extension.
 * @type {readonly string[]}
 * @public
 */
export const LANGUAGES: readonly string[] = Object.freeze(['ts', 'tsx', 'mts', 'js', 'jsx', 'mjs']);

/**
 * @summary The start of the module ids of the files of a run. No file on a disk has such a path, and an example cannot import one.
 * @description The usual `\\0` of a virtual module would leave the files out of the source map.
 * @type {string}
 */
export const PREFIX = 'tsdocurator-run:/';

/**
 * @summary The start of the names of the files of a run in a stack trace. The output has the names without it.
 * @type {string}
 * @public
 */
export const EXAMPLE_SCHEME = 'example:/';
