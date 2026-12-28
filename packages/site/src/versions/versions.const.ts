/**
 * @fileoverview
 * @summary The constants of the versions of a site.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary The alias of the newest release, and the folder of its redirects.
 * @type {string}
 * @public
 */
export const LATEST = 'latest';

/**
 * @summary The file of the record in a version folder.
 * @type {string}
 */
export const RECORD = 'data/version.json';

/**
 * @summary The parts of a version: its numbers, its prerelease and its build.
 * @type {RegExp}
 */
export const VERSION = /^v?(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * @summary The names in the output folder that are not versions: the redirects and the files of the root.
 * @type {RegExp}
 */
export const RESERVED = /^(?:latest|index\.html|(?:versions|releases)\..*)$/i;
