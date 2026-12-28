/**
 * @fileoverview
 * @summary The constants of the badges and the tags of a comment.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { TAG } from '@tsdocurator/core/doctree';

/**
 * @summary The tags that a page shows as a badge, in order.
 * @type {readonly string[]}
 */
export const BADGE_TAGS: readonly string[] = Object.freeze([
  TAG.DEPRECATED,
  TAG.BETA,
  TAG.ALPHA,
  TAG.EXPERIMENTAL,
  TAG.INTERNAL,
]);

/**
 * @summary The tags at the end of a comment, in order. They give a fact, so the catalogs do not translate their text.
 * @type {readonly string[]}
 */
export const FACT_TAGS: readonly string[] = Object.freeze([
  TAG.VERSION,
  TAG.LICENSE,
  TAG.COPYRIGHT,
  TAG.AUTHOR,
]);

/**
 * @summary The icons of the badges that are not modifiers.
 * @type {Readonly<Record<string, string>>}
 */
export const BADGE_ICONS: Readonly<Record<string, string>> = Object.freeze({
  /** A deprecated symbol. */
  deprecated: 'warning',
  /** A beta symbol. */
  beta: 'info',
  /** An alpha symbol. */
  alpha: 'info',
  /** An experimental symbol. */
  experimental: 'info',
  /** An internal symbol. */
  internal: 'lock',
  /** The version that added the symbol. */
  since: 'since',
});

/**
 * @summary The text in the braces of `@defaultValue {…}` that is the inside of an object, such as `size: 5`. The other texts are a value.
 * @type {RegExp}
 */
export const OBJECT_TEXT =
  /^$|^\.{3}|^(?:[\p{ID_Start}$_][\p{ID_Continue}$]*|'[^']*'|"[^"]*"|\d+|\[[^\]]*\])\s*[,:]/u;
