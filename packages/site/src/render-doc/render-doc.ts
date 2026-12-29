/**
 * @fileoverview
 * @summary Writes doc comments, type texts and signatures as HTML, with links from the model.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import {
  NODE_KIND,
  STANDARD_TAGS,
  TAG,
  type IBlockTagNode,
  type IDocComment,
  type IInlineTagNode,
  type TInlineNode,
} from '@tsdocurator/core/doctree';
import type { ILinkTarget, ITypeText } from '@tsdocurator/core/model';
import {
  commentMarkdownText,
  commentPlaceholder,
  renderCommentMarkdown,
} from '@tsdocurator/resources';

import { escapeHtml, escapeUrl } from '../html/index.ts';
import { textDirection } from '../webkrnl-i18n/index.ts';
import { LIST_ITEM, OTHER_STANDARD } from './render-doc.const.ts';
import type { IRenderContext } from './render-doc.types.ts';
import { codeSpanMarkdown, hasContent } from './render-doc.utils.ts';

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
      case NODE_KIND.TEXT:
        source += node.text.replace(/`/g, '\\`').replace(/\{@/g, '{\\@');
        break;
      case NODE_KIND.CODE_SPAN:
        source += codeSpanMarkdown(node.code);
        break;
      case NODE_KIND.CODE_FENCE: {
        const longest = Math.max(2, ...(node.code.match(/`{3,}/g) ?? []).map((run) => run.length));
        // Outside a list, four spaces before a fence make it a plain text block.
        const indent = LIST_ITEM.test(source) ? (node.indent ?? '') : '';
        const fence = `${indent}${'`'.repeat(longest + 1)}`;
        const start = source === '' || source.endsWith('\n') ? '' : '\n';
        source += `${start}${fence}${node.language}\n${node.code}\n${fence}\n`;
        break;
      }
      case NODE_KIND.INLINE_TAG:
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
 * The result has one block element for each block of the text: `<p>`, `<ul>`, `<table>` and so on.
 * When the nodes are the source text in place of a missing translation, each block has a note, and
 * the language and the direction of the source. Screen readers, fonts and the layout use them.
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
    case TAG.LINK:
    case TAG.LINKCODE:
    case TAG.LINKPLAIN:
    case TAG.VALUE: {
      const target = context.linkAt(context.file, node.range.start);
      const label = node.label ?? node.reference?.text ?? node.content;
      const inner =
        node.canonicalName === TAG.LINKCODE ||
        (node.canonicalName === TAG.LINK && node.label === undefined)
          ? `<code>${escapeHtml(label)}</code>`
          : escapeHtml(label);
      const href = target === undefined ? undefined : context.href(target);
      return href === undefined
        ? `<span class="tdc-unlinked">${inner}</span>`
        : `<a href="${escapeUrl(href)}">${inner}</a>`;
    }
    case TAG.CODE:
      return `<code>${escapeHtml(node.content)}</code>`;
    case TAG.INHERIT_DOC:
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
 * @summary The main names of the standard tags. The first call of {@linkcode isOtherTag} makes the set.
 * @type {ReadonlySet<string> | undefined}
 */
let standardNames: ReadonlySet<string> | undefined;

/**
 * @summary Tells if the pages show the text of a tag under the name of the tag.
 *
 * @description
 * These are the tags of the project (from its `tsdoc.json` or from a plugin), the tags that nobody
 * defined, and some standard tags such as `@todo`.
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
  standardNames ??= new Set(STANDARD_TAGS.map((tag) => tag.canonical ?? tag.name));
  return !standardNames.has(name) || OTHER_STANDARD.includes(name);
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
  return hasContent(doc.body) ? doc.body : (blocksOf(doc, TAG.SUMMARY)[0]?.content ?? []);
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
 * When a comment has a body and a `@summary`, the body is the summary of the page. The text of the
 * tag is the start of the description.
 * @param {IDocComment | undefined} doc The comment.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML, or `''`.
 * @public
 */
export function descriptionHtml(doc: IDocComment | undefined, context: IRenderContext): string {
  const summary = doc !== undefined && hasContent(doc.body) ? blocksOf(doc, TAG.SUMMARY) : [];
  return [
    ...summary,
    ...[TAG.DESCRIPTION, TAG.CLASSDESC, TAG.REMARKS].flatMap((name) => blocksOf(doc, name)),
  ]
    .map((block) => inlineHtml(block.content, context))
    .join('');
}

/**
 * @summary Writes a type text with links on the names that the model resolved.
 *
 * @description
 * The function splits the text at the references of the type. Each reference with a page becomes a
 * link, and the rest is escaped text. The result has no element around it.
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
 * The function reads the body, else the `@summary` block, like `summaryHtml`. It keeps text, code
 * spans and the labels of inline tags. It removes the marks of Markdown and the code fences. It
 * joins the lines, and stops at the first empty line. A text longer than `limit` ends with `…`.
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
    tag.canonicalName === TAG.INHERIT_DOC ? '' : (tag.label ?? tag.reference?.text ?? tag.content),
  );
  const first = commentMarkdownText(source, parts);
  return first.length <= limit ? first : `${first.slice(0, limit - 1).trimEnd()}…`;
}
