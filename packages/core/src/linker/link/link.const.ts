/**
 * @fileoverview
 * @summary The constants of the linker.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import { SYMBOL_KIND } from '../../model/model.const.ts';
import type { TSymbolKind } from '../../model/model.types.ts';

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
  SYMBOL_KIND.NAMESPACE,
  SYMBOL_KIND.ENUM,
  SYMBOL_KIND.FUNCTION,
  SYMBOL_KIND.DECORATOR,
  SYMBOL_KIND.GENERATOR,
  SYMBOL_KIND.VARIABLE,
]);

/**
 * @summary The kinds that hold the member of a reference with no name, such as `#member`. For another symbol, its parent holds it.
 * @type {readonly TSymbolKind[]}
 */
export const HOLDERS: readonly TSymbolKind[] = Object.freeze([
  SYMBOL_KIND.CLASS,
  SYMBOL_KIND.INTERFACE,
  SYMBOL_KIND.OBJECT,
  SYMBOL_KIND.ENUM,
]);

/**
 * @summary The kinds of a member that takes the comment of the member that it overrides.
 * @type {readonly TSymbolKind[]}
 */
export const MEMBER_KINDS: readonly TSymbolKind[] = Object.freeze([
  SYMBOL_KIND.METHOD,
  SYMBOL_KIND.GENERATOR,
  SYMBOL_KIND.ACCESSOR,
  SYMBOL_KIND.FIELD,
]);
