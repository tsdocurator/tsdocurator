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
