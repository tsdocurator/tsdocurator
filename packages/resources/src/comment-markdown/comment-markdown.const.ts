/**
 * @fileoverview
 * @summary The constants of the Markdown of a comment.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import { TOKEN_TYPE } from '../markdown-parser/markdown-parser.const.ts';

/**
 * @summary The HTML elements that a doc comment can use. Others, such as `script`, are shown as text.
 * @type {readonly string[]}
 */
export const FORMATTING: readonly string[] = Object.freeze(
  (
    'a abbr b bdi bdo blockquote br caption cite code col colgroup dd del details dfn div dl dt em ' +
    'figcaption figure h4 h5 h6 hr i img ins kbd li mark ol p picture pre q rp rt ruby s samp small ' +
    'source span strong sub summary sup table tbody td tfoot th thead tr u ul var video wbr'
  ).split(' '),
);

/**
 * @summary The formatting elements that have no closing tag.
 * @type {readonly string[]}
 */
export const VOID: readonly string[] = Object.freeze(['br', 'col', 'hr', 'img', 'source', 'wbr']);

/**
 * @summary A tag in raw HTML: the slash of a closing tag, and the name.
 * @type {RegExp}
 */
export const TAG = /<(\/?)([A-Za-z][\w-]*)\b[^>]*>/g;

/**
 * @summary A placeholder: `{`, a private-use character, the position, and `}`.
 * @type {RegExp}
 */
export const PLACEHOLDER = /^\{\uE000(\d+)\}/;

/**
 * @summary The block tokens that get the class `tdc-md`, so the style sheet can style them wherever a comment is.
 * @type {readonly string[]}
 */
export const STYLED: readonly string[] = Object.freeze([
  TOKEN_TYPE.BULLET_LIST_OPEN,
  TOKEN_TYPE.ORDERED_LIST_OPEN,
  TOKEN_TYPE.BLOCKQUOTE_OPEN,
  TOKEN_TYPE.HEADING_OPEN,
  TOKEN_TYPE.HR,
]);
