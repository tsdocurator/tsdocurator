/**
 * @fileoverview
 * @summary Renders the Markdown of a doc comment: the same renderer as for resources, with the rules that a comment needs.
 * @description
 * The parser of doc comments already found the inline tags, the code spans and the code
 * fences. The caller writes the comment as Markdown again, with a placeholder for each
 * inline tag, and this file renders it. So a list can have a `{@link}` tag, and a table
 * cell can have code:
 *
 * ```text
 *   "- See {@link Queue}."  --caller-->  "- See {<0>}."  --renderer-->  <ul><li>See <a ...>
 * ```
 *
 * A comment is a part of a page, not a page. So the rules are different from a resource:
 *
 * | Markdown      | In a doc comment                                                        |
 * | ------------- | ----------------------------------------------------------------------- |
 * | a heading     | three levels down (`#` is `<h4>`), with no id                           |
 * | HTML          | formatting elements in lowercase stay when each one is closed; all other tags are text, so `Promise<T>` keeps its `<T>` |
 * | a line break  | a space                                                                 |
 *
 * @example
 * Render a list with a link
 * ```ts
 * renderCommentMarkdown(`- See ${commentPlaceholder(0)}.`, { parts: ['<a href="Queue.html">Queue</a>'] });
 * // '<ul class="tdc-md"><li>See <a href="Queue.html">Queue</a>.</li></ul>'
 * ```
 * @author MathAid
 */

export { commentMarkdownText, renderCommentMarkdown } from './comment-markdown.ts';
export { commentPlaceholder } from './comment-markdown.utils.ts';
export type { ICommentMarkdownOptions } from './comment-markdown.types.ts';
