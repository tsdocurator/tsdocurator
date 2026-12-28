/**
 * @fileoverview
 * @summary The constants of the sources of the releases.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The address of the public npm registry.
 * @type {string}
 * @public
 */
export const NPM_REGISTRY = 'https://registry.npmjs.org';

/**
 * @summary The time that a registry or GitHub has for one answer, in milliseconds.
 * @type {number}
 */
export const TIMEOUT = 30_000;

/**
 * @summary The number of pages of releases that the function reads from GitHub, with 100 releases on each.
 * @type {number}
 */
export const GITHUB_PAGES = 10;
