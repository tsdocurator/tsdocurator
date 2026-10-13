/**
 * @fileoverview
 * @summary Writes doc comments, type texts and signatures as HTML, with links from the model.
 * @description
 * The renderer turns the comment tree of a symbol into escaped HTML:
 *
 * | Node or tag                       | HTML                                                     |
 * | --------------------------------- | -------------------------------------------------------- |
 * | text                              | paragraphs (an empty line starts a new one)              |
 * | code span, `{@code}`              | `<code>`                                                 |
 * | code fence                        | `<pre tabindex="0"><code>` with the language in `data-language`; focusable, so a keyboard can scroll it |
 * | `{@link}`, `{@linkplain}`, `{@linkcode}`, `{@value}` | `<a>` to the target of the model; plain text when unresolved |
 * | `{@literal}` and other text tags  | escaped text                                             |
 *
 * A comment in the jsdoc-writer style has no body and puts its text in `@summary` and
 * `@description`. The renderer reads both styles. Markdown other than paragraphs and code
 * is kept as text until milestone M8.
 *
 * @example
 * Write the summary of a symbol
 * ```ts
 * summaryHtml(symbol.doc, context);
 * ```
 * @author MathAid
 */

import type {
  IBlockTagNode,
  IDocComment,
  IInlineNode,
  IInlineTagNode,
} from '@altjsdoc/core/doctree';
import type { ILinkTarget, ITypeText } from '@altjsdoc/core/model';

import { escapeHtml, escapeUrl } from './html.ts';
import { textDirection } from './webkrnl-i18n.ts';

/**
 * @summary What the renderer needs to make links on one page.
 * @public
 */
export interface IRenderContext {
  /** The file that the comment comes from, relative to the workspace root, to find its links. */
  readonly file: string;
  /** Returns the target of the reference whose tag starts at a source offset of a file. */
  readonly linkAt: (file: string, at: number) => ILinkTarget | undefined;
  /** Returns the relative URL of a target from the current page, or `undefined` when it has no page. */
  readonly href: (target: ILinkTarget) => string | undefined;
  /** Tells if inline nodes are a fallback to the source text of a translation. Not there in the source locale. */
  readonly untranslated?: (nodes: readonly IInlineNode[]) => boolean;
  /** The source locale, for the `lang` of a fallback. */
  readonly sourceLocale?: string;
  /** The note of a fallback, such as "Not translated", in the language of the page. */
  readonly untranslatedNote?: string;
}

/**
 * @summary Writes inline nodes as HTML, with paragraphs.
 * @param {readonly IInlineNode[]} nodes The nodes.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML, in `<p>` elements and `<pre>` blocks.
 * @public
 */
export function inlineHtml(nodes: readonly IInlineNode[], context: IRenderContext): string {
  let html = '';
  for (const node of nodes) {
    switch (node.kind) {
      case 'text':
        html += escapeHtml(node.text)
          .replace(/\n[ \t]*\n\s*/g, '</p><p>')
          .replace(/\n/g, ' ');
        break;
      case 'codeSpan':
        html += `<code>${escapeHtml(node.code)}</code>`;
        break;
      case 'codeFence':
        html += `</p><pre class="ajd-code" tabindex="0"${node.language === '' ? '' : ` data-language="${escapeHtml(node.language)}"`}><code>${escapeHtml(node.code)}</code></pre><p>`;
        break;
      case 'inlineTag':
        html += inlineTagHtml(node, context);
        break;
    }
  }
  const out = `<p>${html}</p>`.replace(/<p>\s*<\/p>/g, '');
  if (context.untranslated?.(nodes) === true && context.sourceLocale !== undefined) {
    // The fallback keeps the language and the direction of the source, for screen readers,
    // fonts and layout, and a note.
    const note = escapeHtml(context.untranslatedNote ?? '');
    const dir = textDirection(context.sourceLocale);
    return out.replace(
      /<p>/g,
      `<p lang="${escapeHtml(context.sourceLocale)}" dir="${dir}" data-untranslated="${note}">`,
    );
  }
  return out;
}

/**
 * @summary Writes one inline tag as HTML.
 * @param {IInlineTagNode} node The tag.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML.
 */
function inlineTagHtml(node: IInlineTagNode, context: IRenderContext): string {
  switch (node.canonicalName) {
    case 'link':
    case 'linkcode':
    case 'linkplain':
    case 'value': {
      const target = context.linkAt(context.file, node.range.start);
      const label = node.label ?? node.reference?.text ?? node.content;
      const inner =
        node.canonicalName === 'linkcode' ||
        (node.canonicalName === 'link' && node.label === undefined)
          ? `<code>${escapeHtml(label)}</code>`
          : escapeHtml(label);
      const href = target === undefined ? undefined : context.href(target);
      return href === undefined
        ? `<span class="ajd-unlinked">${inner}</span>`
        : `<a href="${escapeUrl(href)}">${inner}</a>`;
    }
    case 'code':
      return `<code>${escapeHtml(node.content)}</code>`;
    case 'inheritDoc':
      return '';
    default:
      return escapeHtml(node.content);
  }
}

/**
 * @summary Returns the blocks of a comment with a main name.
 * @param {IDocComment | undefined} doc The comment.
 * @param {string} name The main name of the tag.
 * @returns {IBlockTagNode[]} The blocks, in order.
 * @public
 */
export function blocksOf(doc: IDocComment | undefined, name: string): IBlockTagNode[] {
  return doc?.blocks.filter((block) => block.canonicalName === name) ?? [];
}

/**
 * @summary Tells if inline nodes have any text other than white space.
 * @param {readonly IInlineNode[]} nodes The nodes.
 * @returns {boolean} `true` when there is content.
 */
function hasContent(nodes: readonly IInlineNode[]): boolean {
  return nodes.some((node) => node.kind !== 'text' || node.text.trim() !== '');
}

/**
 * @summary Writes the summary of a comment: the body, else the `@summary` block.
 * @param {IDocComment | undefined} doc The comment.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML, or `''` when there is none.
 * @public
 */
export function summaryHtml(doc: IDocComment | undefined, context: IRenderContext): string {
  if (doc === undefined) {
    return '';
  }
  if (hasContent(doc.body)) {
    return inlineHtml(doc.body, context);
  }
  const summary = blocksOf(doc, 'summary')[0];
  return summary === undefined ? '' : inlineHtml(summary.content, context);
}

/**
 * @summary Writes the first paragraph of the summary, for a list entry.
 * @param {IDocComment | undefined} doc The comment.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML of one paragraph, or `''`.
 * @public
 */
export function shortSummaryHtml(doc: IDocComment | undefined, context: IRenderContext): string {
  const html = summaryHtml(doc, context);
  const end = html.indexOf('</p>');
  return end < 0 ? html : html.slice(0, end + 4);
}

/**
 * @summary Writes the description of a comment: the `@description` blocks and the `@remarks` blocks.
 * @param {IDocComment | undefined} doc The comment.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML, or `''`.
 * @public
 */
export function descriptionHtml(doc: IDocComment | undefined, context: IRenderContext): string {
  return [...blocksOf(doc, 'description'), ...blocksOf(doc, 'remarks')]
    .map((block) => inlineHtml(block.content, context))
    .join('');
}

/**
 * @summary Writes a type text with links on the names that the model resolved.
 *
 * @description
 * The text is split at the references of the type. Each reference with a page becomes a
 * link; the rest is escaped text. The result has no element around it.
 *
 * @example
 * Example 1: A generic type
 * ```ts
 * typeHtml({ text: 'PriorityQueue<Square>', written: true, references: [...] }, href);
 * // '<a href="...">PriorityQueue</a>&lt;<a href="...">Square</a>&gt;'
 * ```
 *
 * @example
 * Example 2: An inferred type
 * ```ts
 * typeHtml({ text: 'number', written: false }, href); // 'number'
 * ```
 *
 * @param {ITypeText} type The type text.
 * @param {(target: ILinkTarget) => string | undefined} href Returns the URL of a target.
 * @returns {string} The HTML.
 *
 * @public
 */
export function typeHtml(
  type: ITypeText,
  href: (target: ILinkTarget) => string | undefined,
): string {
  let html = '';
  let position = 0;
  for (const reference of [...(type.references ?? [])].sort((a, b) => a.start - b.start)) {
    if (reference.start < position) {
      continue;
    }
    html += escapeHtml(type.text.slice(position, reference.start));
    const name = escapeHtml(type.text.slice(reference.start, reference.end));
    const url = reference.target === undefined ? undefined : href({ ref: reference.target });
    html += url === undefined ? name : `<a href="${escapeUrl(url)}">${name}</a>`;
    position = reference.end;
  }
  return html + escapeHtml(type.text.slice(position));
}

/**
 * @summary Writes the first paragraph of the summary of a comment as plain text, for a hover card.
 *
 * @description
 * The function reads the body, else the `@summary` block, like `summaryHtml`. It keeps
 * text, code spans and the labels of inline tags, leaves out code fences, joins the lines
 * and stops at the first empty line. A text longer than `limit` ends with `…`.
 *
 * @example
 * Example 1: A summary with a link
 * ```ts
 * summaryText(doc); // 'Returns the first value. See PriorityQueue.dequeue.'
 * ```
 *
 * @example
 * Example 2: A short card
 * ```ts
 * summaryText(doc, 40); // 'A binary-heap priority queue. The comp…'
 * ```
 *
 * @param {IDocComment | undefined} doc The comment.
 * @param {number} [limit] The most characters to keep. Default: `240`.
 * @returns {string} The text, or `''` when there is no summary.
 *
 * @public
 */
export function summaryText(doc: IDocComment | undefined, limit = 240): string {
  if (doc === undefined) {
    return '';
  }
  const nodes = hasContent(doc.body) ? doc.body : (blocksOf(doc, 'summary')[0]?.content ?? []);
  let text = '';
  for (const node of nodes) {
    switch (node.kind) {
      case 'text':
        text += node.text;
        break;
      case 'codeSpan':
        text += node.code;
        break;
      case 'codeFence':
        text += '\n\n';
        break;
      case 'inlineTag':
        text +=
          node.canonicalName === 'inheritDoc'
            ? ''
            : (node.label ?? node.reference?.text ?? node.content);
        break;
    }
  }
  const first = (text.trim().split(/\n[ \t]*\n/)[0] ?? '').replace(/\s+/g, ' ').trim();
  return first.length <= limit ? first : `${first.slice(0, limit - 1).trimEnd()}…`;
}
