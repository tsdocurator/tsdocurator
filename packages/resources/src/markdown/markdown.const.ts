/**
 * @fileoverview
 * @summary The constants of the Markdown of a document.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import { REFERENCE } from '../markdown-parser/markdown-parser.const.ts';

/**
 * @summary A `{@link}` tag anywhere in HTML text.
 * @type {RegExp}
 */
export const HTML_REFERENCE = new RegExp(REFERENCE.source.slice(1), 'g');
