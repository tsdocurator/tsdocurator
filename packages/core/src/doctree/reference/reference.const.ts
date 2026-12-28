/**
 * @fileoverview
 * @summary The constants of the references.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The pattern of a JavaScript identifier.
 * @type {RegExp}
 */
export const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*$/u;

/**
 * @summary The pattern of a web address, or of a `mailto:` address.
 * @type {RegExp}
 */
export const URL_PATTERN = /^(?:[a-z][a-z0-9+.-]*:\/\/|mailto:)\S+$/i;

/**
 * @summary The schemes whose colon is a part of a module specifier, for example `node:fs`.
 * @type {RegExp}
 */
export const SCHEME = /^(?:node|npm|jsr|bun|deno|data|file):/;

/**
 * @summary The characters that open a nested part, such as a parameter list or a type argument.
 * @type {string}
 */
export const OPENERS = '([{<';

/**
 * @summary The characters that close a nested part.
 * @type {string}
 */
export const CLOSERS = ')]}>';
