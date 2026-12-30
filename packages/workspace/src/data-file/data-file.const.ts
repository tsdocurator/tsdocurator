/**
 * @fileoverview
 * @summary The constants of the data files.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary The ending that a code file gets after its own one, when a tool must not read it as code.
 * @type {string}
 * @public
 */
export const DATA_ENDING = '.txt';

/**
 * @summary A name that has the ending of a code file, and then {@linkcode DATA_ENDING}. The group is the name of the code file.
 * @type {RegExp}
 */
export const DATA_FILE = /^(.+\.(?:[cm]?[jt]s|[jt]sx))\.txt$/;
