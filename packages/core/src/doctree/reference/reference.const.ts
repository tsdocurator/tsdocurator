/**
 * @fileoverview
 * @summary The constants of the references.
 * @description
 * The overview of the module is in `index.ts`.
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

/**
 * @summary The start of a JSDoc namepath that names a module, such as `module:queue~Job`.
 * @type {string}
 */
export const MODULE_PREFIX = 'module:';
