/**
 * @fileoverview
 * @summary Renders the Markdown of a doc comment: the same renderer as for resources, with the rules that a comment needs.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type MarkdownIt from 'markdown-it';

import { TOKEN_TYPE } from '../markdown-parser/markdown-parser.const.ts';
import { createMarkdownIt } from '../markdown-parser/markdown-parser.ts';
import type { IRenderEnv } from '../markdown-parser/markdown-parser.types.ts';
import { plainText } from '../markdown-parser/markdown-parser.utils.ts';
import { FORMATTING, STYLED } from './comment-markdown.const.ts';
import type { ICommentEnv, ICommentMarkdownOptions } from './comment-markdown.types.ts';
import {
  firstBlockEnd,
  formattingOnly,
  placeholderRule,
  unbalancedElements,
} from './comment-markdown.utils.ts';

/**
 * @summary The markdown-it instances for comments, with and without HTML.
 * @type {Map<boolean, MarkdownIt>}
 */
const instances = new Map<boolean, MarkdownIt>();

/**
 * @summary Returns the shared markdown-it instance for comments.
 * @param {boolean} html Keeps formatting elements.
 * @returns {MarkdownIt} The instance.
 */
function commentMarkdownIt(html: boolean): MarkdownIt {
  const known = instances.get(html);
  if (known !== undefined) {
    return known;
  }
  const md = createMarkdownIt(html);
  md.inline.ruler.after('backticks', TOKEN_TYPE.PART, placeholderRule);
  const rules = md.renderer.rules;
  rules[TOKEN_TYPE.PART] = (tokens, index, _options, env: ICommentEnv) =>
    env.parts[Number(tokens[index]?.content)] ?? '';
  rules['softbreak'] = () => ' ';
  // The base rule makes ids for the contents of a document. A comment has none.
  rules[TOKEN_TYPE.HEADING_OPEN] = (tokens, index, options, _env, self) =>
    self.renderToken(tokens, index, options);
  const link = rules[TOKEN_TYPE.HTML_INLINE];
  rules[TOKEN_TYPE.HTML_INLINE] = (tokens, index, options, env: ICommentEnv, self) => {
    const content = tokens[index]?.content ?? '';
    const out = formattingOnly(content, env);
    return out === content ? (link?.(tokens, index, options, env, self) ?? out) : out;
  };
  const block = rules[TOKEN_TYPE.HTML_BLOCK];
  rules[TOKEN_TYPE.HTML_BLOCK] = (tokens, index, options, env: ICommentEnv, self) => {
    const content = tokens[index]?.content ?? '';
    const out = formattingOnly(content, env);
    return out === content ? (block?.(tokens, index, options, env, self) ?? out) : `<p>${out}</p>`;
  };
  instances.set(html, md);
  return md;
}

/**
 * @summary Renders the Markdown of a doc comment as HTML.
 *
 * @description
 * The function renders paragraphs, lists, tables, emphasis, quotes, links and code. It puts
 * the HTML of `parts` in place of the placeholders. Lists, quotes, headings and rules at any
 * depth have the class `tdc-md`.
 *
 * @example
 * Example 1: A table of a comment
 * ```ts
 * renderCommentMarkdown('| Key | Value |\n| --- | --- |\n| a | 1 |', { parts: [] });
 * ```
 *
 * @example
 * Example 2: A generic type in the text is not an HTML element
 * ```ts
 * renderCommentMarkdown('Returns a Promise<T>.', { parts: [] }); // '<p>Returns a Promise&lt;T&gt;.</p>'
 * ```
 *
 * @example
 * Example 3: The first block of a translation
 * ```ts
 * renderCommentMarkdown(text, { parts, html: false, first: true, attributes: { lang: 'fr' } });
 * ```
 *
 * @param {string} source The Markdown, with placeholders.
 * @param {ICommentMarkdownOptions} options The parts, the addresses and the attributes.
 * @returns {string} The HTML, with no line break at the end.
 *
 * @public
 */
export function renderCommentMarkdown(source: string, options: ICommentMarkdownOptions): string {
  const md = commentMarkdownIt(options.html ?? true);
  const base: IRenderEnv = {
    options: options.href === undefined ? {} : { href: options.href },
    ids: new Map(),
    headings: [],
    unresolved: [],
  };
  let tokens = md.parse(source, base);
  if (options.first === true) {
    tokens = tokens.slice(0, firstBlockEnd(tokens));
  }
  for (const token of tokens) {
    if (token.type === TOKEN_TYPE.HEADING_OPEN || token.type === TOKEN_TYPE.HEADING_CLOSE) {
      token.tag = `h${Math.min(6, Number(token.tag.slice(1)) + 3)}`;
    }
    if (STYLED.includes(token.type)) {
      token.attrJoin('class', 'tdc-md');
    }
    if (token.level === 0 && token.nesting >= 0 && token.type !== TOKEN_TYPE.HTML_BLOCK) {
      for (const [name, value] of Object.entries(options.attributes ?? {})) {
        token.attrSet(name, value);
      }
    }
  }
  const env: ICommentEnv = {
    ...base,
    parts: options.parts,
    unbalanced: unbalancedElements(tokens),
  };
  // The line breaks between two blocks go away, and the line breaks of a code block stay.
  return md.renderer
    .render(tokens, md.options, env)
    .replace(
      /(<pre[\s>].*?<\/pre>)\n*|>\n+(?=<)/gs,
      (_match, code: string | undefined) => code ?? '>',
    )
    .trim();
}

/**
 * @summary Returns the plain text of the first paragraph, list item or heading of a comment.
 *
 * @description
 * The function removes the marks of Markdown and the HTML tags, and puts `parts` in place of
 * the placeholders. Code blocks are left out. The hover cards and the search show this text.
 *
 * @example
 * Example 1: Emphasis and code
 * ```ts
 * commentMarkdownText('The **first** value of `queue`.\n\nMore.', []); // 'The first value of queue.'
 * ```
 *
 * @example
 * Example 2: A link
 * ```ts
 * commentMarkdownText(`See ${commentPlaceholder(0)}.`, ['Queue']); // 'See Queue.'
 * ```
 *
 * @param {string} source The Markdown, with placeholders.
 * @param {readonly string[]} parts The text of each placeholder.
 * @returns {string} The text, or `''`.
 *
 * @public
 */
export function commentMarkdownText(source: string, parts: readonly string[]): string {
  const tokens = commentMarkdownIt(true).parse(source, {});
  const first = tokens.find((token) => token.type === TOKEN_TYPE.INLINE);
  const children = (first?.children ?? []).map((token) => {
    if (token.type === TOKEN_TYPE.PART) {
      token.content = parts[Number(token.content)] ?? '';
      token.type = TOKEN_TYPE.TEXT;
    } else if (
      token.type === TOKEN_TYPE.HTML_INLINE &&
      !FORMATTING.includes(/\w+/.exec(token.content)?.[0] ?? '')
    ) {
      // `Promise<T>` in the text: not an element, so it stays.
      token.type = TOKEN_TYPE.TEXT;
    }
    return token;
  });
  return plainText(children).replace(/\s+/g, ' ').trim();
}
