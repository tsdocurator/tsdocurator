/**
 * @fileoverview
 * @summary Writes doc comments, type texts and signatures as HTML, with links from the model.
 * @description
 * The renderer turns the comment tree of a symbol into HTML:
 *
 * | Node or tag                       | HTML                                                     |
 * | --------------------------------- | -------------------------------------------------------- |
 * | text                              | Markdown: paragraphs, lists, tables, emphasis, quotes and links |
 * | code span, `{@code}`              | `<code>`                                                 |
 * | code fence                        | `<pre tabindex="0"><code>` with the language in `data-language` and a class for each part of the code; focusable, so a keyboard can scroll it |
 * | `{@link}`, `{@linkplain}`, `{@linkcode}`, `{@value}` | `<a>` to the target of the model; plain text when unresolved |
 * | `{@literal}` and other text tags  | escaped text                                             |
 *
 * A comment in the jsdoc-writer style has no body and puts its text in `@summary` and
 * `@description`. The renderer reads both styles.
 *
 * The comment tree has its tags and its code already apart, so the renderer writes the nodes
 * as Markdown again, with a placeholder for each inline tag, and gives the text to
 * `renderCommentMarkdown` of `@tsdocurator/resources`:
 *
 * ```text
 *   nodes --> Markdown with placeholders --> markdown-it --> HTML with the links of the tags
 * ```
 *
 * @example
 * Write the summary of a symbol
 * ```ts
 * summaryHtml(symbol.doc, context);
 * ```
 * @author MathAid
 */

export {
  blocksOf,
  descriptionHtml,
  inlineHtml,
  isOtherTag,
  otherBlocks,
  shortSummaryHtml,
  summaryHtml,
  summaryText,
  typeHtml,
} from './render-doc.ts';
export type { IRenderContext } from './render-doc.types.ts';
