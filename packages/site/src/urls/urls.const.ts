/**
 * @fileoverview
 * @summary The constants of the addresses of the pages.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary The Windows device names that cannot be file names, with any extension.
 * @type {RegExp}
 */
export const RESERVED = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\..*)?$/i;
