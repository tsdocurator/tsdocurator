/**
 * @fileoverview
 * @summary The constants of the linker.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The pattern of a JavaScript identifier.
 * @type {RegExp}
 */
export const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*$/u;

/**
 * @summary The pattern that splits a symbol id into its file and its name path.
 * @description The file ends with a source extension, so a Windows drive letter such as `C:` does not split it.
 * @type {RegExp}
 */
export const ID_PARTS = /^(.*?\.(?:d\.)?[cm]?[jt]sx?):(.*)$/;

/**
 * @summary The kinds whose members follow `.` in a reference, as static members do.
 * @type {readonly string[]}
 */
export const DOT_PARENTS: readonly string[] = Object.freeze([
  'namespace',
  'enum',
  'function',
  'decorator',
  'generator',
  'variable',
]);
