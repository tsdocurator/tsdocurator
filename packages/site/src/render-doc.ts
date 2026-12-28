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

import {
  STANDARD_TAGS,
  type IBlockTagNode,
  type IDocComment,
  type TInlineNode,
  type IInlineTagNode,
} from '@tsdocurator/core/doctree';
import type { ILinkTarget, ITypeText } from '@tsdocurator/core/model';
import {
  commentMarkdownText,
  commentPlaceholder,
  renderCommentMarkdown,
} from '@tsdocurator/resources';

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
  /** Rewrites the address of a Markdown link or image, as in `renderMarkdown`. */
  readonly address?: (href: string, kind: 'link' | 'image') => string | null | undefined;
  /** The locale of the page. In another locale than `sourceLocale`, a comment with a translation comes from outside the repository, so its HTML is text (R-21). */
  readonly locale?: string;
  /** Tells if inline nodes are a fallback to the source text of a translation. Not there in the source locale. */
  readonly untranslated?: (nodes: readonly TInlineNode[]) => boolean;
  /** The source locale, for the `lang` of a fallback. */
  readonly sourceLocale?: string;
  /** The note of a fallback, such as "Not translated", in the language of the page. */
  readonly untranslatedNote?: string;
}

/**
 * @summary A line that starts a list item, in Markdown.
 * @type {RegExp}
 */
const LIST_ITEM = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]/m;

/**
 * @summary Writes a code span with enough backticks for the code in it.
 * @param {string} code The code.
 * @returns {string} The Markdown.
 */
function codeSpanMarkdown(code: string): string {
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const ticks = '`'.repeat(longest + 1);
  const pad = /^`|`$/.test(code) || (/^ .* $/s.test(code) && code.trim() !== '') ? ' ' : '';
  return `${ticks}${pad}${code}${pad}${ticks}`;
}

/**
 * @summary Writes inline nodes as Markdown, with a placeholder for each inline tag.
 * @description
 * The parser removed the backslash of `\{`, `\@` and `` \` ``, so a backtick or a `{@` in a
 * text node is plain text. The function writes the backslash again.
 * @param {readonly TInlineNode[]} nodes The nodes.
 * @param {(tag: IInlineTagNode) => string} part Returns the content of the placeholder of a tag.
 * @returns {[source: string, parts: string[]]} The Markdown, and the content of each placeholder.
 */
function markdownOf(
  nodes: readonly TInlineNode[],
  part: (tag: IInlineTagNode) => string,
): [source: string, parts: string[]] {
  let source = '';
  const parts: string[] = [];
  for (const node of nodes) {
    switch (node.kind) {
      case 'text':
        source += node.text.replace(/`/g, '\\`').replace(/\{@/g, '{\\@');
        break;
      case 'codeSpan':
        source += codeSpanMarkdown(node.code);
        break;
      case 'codeFence': {
        const longest = Math.max(2, ...(node.code.match(/`{3,}/g) ?? []).map((run) => run.length));
        // Outside a list, four spaces before a fence make it a plain text block.
        const indent = LIST_ITEM.test(source) ? (node.indent ?? '') : '';
        const fence = `${indent}${'`'.repeat(longest + 1)}`;
        const start = source === '' || source.endsWith('\n') ? '' : '\n';
        source += `${start}${fence}${node.language}\n${node.code}\n${fence}\n`;
        break;
      }
      case 'inlineTag':
        source += commentPlaceholder(parts.length);
        parts.push(part(node));
        break;
    }
  }
  return [source, parts];
}

/**
 * @summary Writes inline nodes as HTML, with their Markdown.
 *
 * @description
 * The result has one block element for each block of the text: `<p>`, `<ul>`, `<table>` and
 * so on. When the nodes are the source text in place of a missing translation, each block
 * has the language and the direction of the source, for screen readers, fonts and layout,
 * and a note.
 *
 * @example
 * Example 1: A comment with a list
 * ```ts
 * inlineHtml(doc.body, context); // '<p>The steps:</p><ul class="tdc-md"><li>One.</li></ul>'
 * ```
 *
 * @example
 * Example 2: Only the first block, for a row of a list
 * ```ts
 * inlineHtml(doc.body, context, true); // '<p>The steps:</p>'
 * ```
 *
 * @param {readonly TInlineNode[]} nodes The nodes.
 * @param {IRenderContext} context The link context.
 * @param {boolean} [first] Writes only the first block. Default: `false`.
 * @returns {string} The HTML, or `''` when there is no content.
 *
 * @public
 */
export function inlineHtml(
  nodes: readonly TInlineNode[],
  context: IRenderContext,
  first = false,
): string {
  if (!hasContent(nodes)) {
    return '';
  }
  const [source, parts] = markdownOf(nodes, (tag) => inlineTagHtml(tag, context));
  const fallback = context.untranslated?.(nodes) === true;
  return renderCommentMarkdown(source, {
    parts,
    first,
    html: fallback || context.locale === undefined || context.locale === context.sourceLocale,
    ...(context.address === undefined ? {} : { href: context.address }),
    ...(fallback && context.sourceLocale !== undefined
      ? {
          attributes: {
            lang: context.sourceLocale,
            dir: textDirection(context.sourceLocale),
            'data-untranslated': context.untranslatedNote ?? '',
          },
        }
      : {}),
  });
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
        ? `<span class="tdc-unlinked">${inner}</span>`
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
 * @summary The standard tags with text that {@linkcode otherBlocks} returns. Each other standard tag has its own place on a page, or is not for the reader, such as `@privateRemarks`.
 * @type {ReadonlySet<string>}
 */
const OTHER_STANDARD: ReadonlySet<string> = new Set([
  'event',
  'fires',
  'listens',
  'requires',
  'todo',
  'tutorial',
  'yields',
]);

/**
 * @summary The main names of the standard tags.
 * @type {ReadonlySet<string>}
 */
const STANDARD: ReadonlySet<string> = new Set(
  STANDARD_TAGS.map((tag) => tag.canonical ?? tag.name),
);

/**
 * @summary Tells if the pages show the text of a tag under the name of the tag.
 *
 * @description
 * These are the tags of the project, from its `tsdoc.json` or from a plugin, the tags that
 * nobody defined, and some standard tags such as `@todo`.
 *
 * @example
 * Example 1: A tag of the project
 * ```ts
 * isOtherTag('route'); // true
 * ```
 *
 * @example
 * Example 2: A tag that has its own place, and one that is not for the reader
 * ```ts
 * isOtherTag('returns'); // false
 * isOtherTag('privateRemarks'); // false
 * ```
 *
 * @param {string} name The main name of the tag.
 * @returns {boolean} `true` for such a tag.
 * @internal
 */
export function isOtherTag(name: string): boolean {
  return !STANDARD.has(name) || OTHER_STANDARD.has(name);
}

/**
 * @summary Returns the blocks with text that have no place of their own on a page, by the main name of their tag.
 * @param {IDocComment | undefined} doc The comment.
 * @returns {Map<string, IBlockTagNode[]>} The blocks, in the order of the comment.
 * @internal
 */
export function otherBlocks(doc: IDocComment | undefined): Map<string, IBlockTagNode[]> {
  const blocks = new Map<string, IBlockTagNode[]>();
  for (const block of doc?.blocks ?? []) {
    if (isOtherTag(block.canonicalName) && hasContent(block.content)) {
      blocks.set(block.canonicalName, [...(blocks.get(block.canonicalName) ?? []), block]);
    }
  }
  return blocks;
}

/**
 * @summary Tells if inline nodes have any text other than white space.
 * @param {readonly TInlineNode[]} nodes The nodes.
 * @returns {boolean} `true` when there is content.
 */
function hasContent(nodes: readonly TInlineNode[]): boolean {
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
  return inlineHtml(summaryNodes(doc), context);
}

/**
 * @summary Returns the nodes of the summary of a comment: the body, else the `@summary` block.
 * @param {IDocComment | undefined} doc The comment.
 * @returns {readonly TInlineNode[]} The nodes, or an empty array.
 */
function summaryNodes(doc: IDocComment | undefined): readonly TInlineNode[] {
  if (doc === undefined) {
    return [];
  }
  return hasContent(doc.body) ? doc.body : (blocksOf(doc, 'summary')[0]?.content ?? []);
}

/**
 * @summary Writes the first paragraph or other block of the summary, for a list entry.
 * @param {IDocComment | undefined} doc The comment.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML of one block, or `''`.
 * @public
 */
export function shortSummaryHtml(doc: IDocComment | undefined, context: IRenderContext): string {
  return inlineHtml(summaryNodes(doc), context, true);
}

/**
 * @summary Writes the description of a comment: the `@description` blocks and the `@remarks` blocks.
 * @description
 * When a comment has a body and a `@summary` too, the body is the summary of the page, and the
 * text of the tag is the start of the description.
 * @param {IDocComment | undefined} doc The comment.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML, or `''`.
 * @public
 */
export function descriptionHtml(doc: IDocComment | undefined, context: IRenderContext): string {
  const summary = doc !== undefined && hasContent(doc.body) ? blocksOf(doc, 'summary') : [];
  return [
    ...summary,
    ...['description', 'classdesc', 'remarks'].flatMap((name) => blocksOf(doc, name)),
  ]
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
 * text, code spans and the labels of inline tags, removes the marks of Markdown, leaves out
 * code fences, joins the lines and stops at the first empty line. A text longer than `limit`
 * ends with `…`.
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
  const [source, parts] = markdownOf(summaryNodes(doc), (tag) =>
    tag.canonicalName === 'inheritDoc' ? '' : (tag.label ?? tag.reference?.text ?? tag.content),
  );
  const first = commentMarkdownText(source, parts);
  return first.length <= limit ? first : `${first.slice(0, limit - 1).trimEnd()}…`;
}
