/**
 * @fileoverview
 * @summary The constants of the translation of a document.
 * @description
 * The overview of the module is in `index.ts`.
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
