/**
 * @fileoverview
 * @summary Renders the Markdown of a resource as HTML, with heading ids, rewritten local links, `{@link}` tags and the code and table markup of the site.
 * @description
 * The renderer is markdown-it with CommonMark, tables and strikethrough. tsdocurator adds:
 *
 * | Markdown                         | HTML                                                       |
 * | -------------------------------- | ---------------------------------------------------------- |
 * | `## Two words`                   | `<h2 id="two-words">`: GitHub ids, so links to `#two-words` work |
 * | `[text](other.md#part)`          | the address that the caller gives, such as the page of `other.md` |
 * | `![alt](image.png)`, `<img src>` | the address of the copied file                             |
 * | `{@link Queue}`, `{@linkcode}`    | a link to the page of the symbol; text when unresolved     |
 * | a code fence                     | `<pre class="tdc-code" tabindex="0" data-language>`, with the classes of `highlightCode` |
 * | a table                          | in a focusable box that scrolls sideways                   |
 *
 * Repository Markdown is trusted, so its HTML is kept (A-09). Pass `html: false` for text
 * from outside the repository. The option `translation` puts the translations of a catalog in
 * place, with their HTML as text (`translate.ts`).
 *
 * @example
 * Render a README with links to other pages
 * ```ts
 * const { html, headings } = renderMarkdown(text, {
 *   href: (href) => (href.endsWith('.md') ? href.replace(/\.md$/, '.html') : undefined),
 * });
 * ```
 * @author MathAid
 */

export {
  createMarkdownIt,
  htmlLinks,
  markdownIt,
  markdownLinks,
  plainText,
  renderHtml,
  renderMarkdown,
  slugify,
  type IMarkdownHeading,
  type IMarkdownLink,
  type IMarkdownOptions,
  type IMarkdownReference,
  type IMarkdownScan,
  type IRenderedMarkdown,
  type IRenderEnv,
} from './markdown.ts';
