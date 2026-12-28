/**
 * @fileoverview
 * @summary The constants of the Markdown parser.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary A `{@link}` tag: the tag name, the target, and the text after `|` or a space.
 * @type {RegExp}
 */
export const REFERENCE =
  /^\{@(link|linkcode|linkplain)\s+([^\s|}]+)(?:\s*\|\s*([^}]*?)|\s+([^}]*?))?\s*\}/;

/**
 * @summary An `src` or `href` attribute in raw HTML.
 * @type {RegExp}
 */
export const HTML_ADDRESS = /\b(src|href)(\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi;

/**
 * @summary The kinds of an address in a document, by name.
 */
export const ADDRESS_KIND = Object.freeze({
  /** The address of a link. */
  LINK: 'link',
  /** The address of an image. */
  IMAGE: 'image',
} as const);

/**
 * @summary The types of the tokens that the code reads or makes, by name.
 * @description
 * markdown-it defines all of them except `PART` and `REFERENCE`, which the rules of this package make.
 */
export const TOKEN_TYPE = Object.freeze({
  /** The start of a quotation. */
  BLOCKQUOTE_OPEN: 'blockquote_open',
  /** The start of a list with bullets. */
  BULLET_LIST_OPEN: 'bullet_list_open',
  /** Code with four spaces before each line. */
  CODE_BLOCK: 'code_block',
  /** Code inside text. */
  CODE_INLINE: 'code_inline',
  /** A code fence. */
  FENCE: 'fence',
  /** The end of a heading. */
  HEADING_CLOSE: 'heading_close',
  /** The start of a heading. */
  HEADING_OPEN: 'heading_open',
  /** A line between two parts. */
  HR: 'hr',
  /** HTML that is a block. */
  HTML_BLOCK: 'html_block',
  /** HTML inside text. */
  HTML_INLINE: 'html_inline',
  /** An image. */
  IMAGE: 'image',
  /** The text of a block. Its children are the parts of the text. */
  INLINE: 'inline',
  /** The start of a link. */
  LINK_OPEN: 'link_open',
  /** The start of a list with numbers. */
  ORDERED_LIST_OPEN: 'ordered_list_open',
  /** A part of a doc comment that is not Markdown, such as an inline tag. */
  PART: 'tdc_part',
  /** A `{@link}` tag in a document. */
  REFERENCE: 'tdc_reference',
  /** The start of a table. */
  TABLE_OPEN: 'table_open',
  /** Plain text. */
  TEXT: 'text',
} as const);
