/**
 * @fileoverview
 * @summary The constants of the parser of doc comments.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary A line that opens or closes a code fence: three or more backticks or tildes.
 * @description Group 2 is the fence, group 3 the info text after it.
 * @type {RegExp}
 */
export const FENCE = /^([ \t]*)(`{3,}|~{3,})(.*)$/;

/**
 * @summary A block tag at the start of a line, followed by white space, `{` or the end.
 * @description `@logged(` is not a tag, so a decorator in example code stays code.
 * @type {RegExp}
 */
export const BLOCK_TAG = /^([ \t]*)@([A-Za-z][\w-]*)(?=\s|\{|$)/;

/**
 * @summary The pattern of a tag name.
 * @type {RegExp}
 */
export const TAG_NAME = /^[A-Za-z][\w-]*/;

/**
 * @summary The characters that a backslash escapes in inline content.
 * @type {string}
 */
export const ESCAPABLE = '{}@`\\';
