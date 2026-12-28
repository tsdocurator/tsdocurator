/**
 * @fileoverview
 * @summary The constants of the messages and the translations.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import { TAG } from '@tsdocurator/core/doctree';

/**
 * @summary The block tags whose content is translatable, keyed by count (`#returns`, `#throws.2`).
 * @type {readonly string[]}
 */
export const COUNTED_BLOCKS: readonly string[] = Object.freeze([
  TAG.DESCRIPTION,
  TAG.REMARKS,
  TAG.RETURNS,
  TAG.THROWS,
  TAG.DEFAULT_VALUE,
  TAG.DEPRECATED,
  TAG.NOTE,
]);

/**
 * @summary The block tags whose content is translatable, keyed by their parameter name.
 * @type {readonly string[]}
 */
export const NAMED_BLOCKS: readonly string[] = Object.freeze([TAG.PARAM, TAG.TEMPLATE]);

/**
 * @summary The least likeness of two texts, from 0 to 1, for the second to be a change of the first.
 * @type {number}
 */
export const ALIKE = 0.5;

/**
 * @summary The end of the catalog key of a summary. The other parts of a comment use the name of their tag.
 * @type {string}
 */
export const SUMMARY_SUFFIX = '#summary';
