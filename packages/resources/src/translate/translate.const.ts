/**
 * @fileoverview
 * @summary The constants of the translation of a document.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary A formatting element with no attributes: the slash of a closing tag, and the name.
 * @type {RegExp}
 */
export const PLAIN_TAG =
  /^<(\/?)(b|br|code|del|em|i|ins|kbd|mark|q|s|samp|small|strong|sub|sup|u|var|wbr)\s*\/?>$/i;

/**
 * @summary The words that are the same in every language: package names, paths, addresses, versions and numbers.
 * @type {RegExp}
 */
export const NAMES = /\S*[/@]\S*|\bv?\d[\w.+-]*/g;
