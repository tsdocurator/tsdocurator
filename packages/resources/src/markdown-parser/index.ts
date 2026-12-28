/**
 * @fileoverview
 * @summary The Markdown parser of tsdocurator: markdown-it, with the inline references of doc comments and the layout of the site.
 * @description
 * The modules `markdown`, `translate` and `comment-markdown` use the same parser. They cannot
 * import each other for it, because that makes a cycle. So the parser is a module of its own.
 *
 * ```text
 *   comment-markdown --+
 *   markdown ----------+--> markdown-parser --> highlight
 *   translate ---------+
 * ```
 *
 * The module is internal.
 * @author MathAid
 */

export { HTML_ADDRESS, REFERENCE } from './markdown-parser.const.ts';
export { createMarkdownIt, markdownIt } from './markdown-parser.ts';
export type { ILinkMeta, IReferenceMeta, IRenderEnv } from './markdown-parser.types.ts';
export { plainText, referenceHtml, rewriteAddresses } from './markdown-parser.utils.ts';
