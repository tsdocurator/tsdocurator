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

import type MarkdownIt from 'markdown-it';
import type StateInline from 'markdown-it/lib/rules_inline/state_inline.mjs';
import type Token from 'markdown-it/lib/token.mjs';

import { escape } from './escape.ts';
import { createMarkdownIt, plainText, type IRenderEnv } from './markdown.ts';

/**
 * @summary The options of {@linkcode renderCommentMarkdown}.
 * @public
 */
export interface ICommentMarkdownOptions {
  /** The HTML of each placeholder, by its position. */
  readonly parts: readonly string[];
  /** Keeps the formatting elements of the comment. Default: `true`. Pass `false` for text from outside the repository, such as a translation. */
  readonly html?: boolean;
  /** Rewrites the address of a link or an image, as in `renderMarkdown`. */
  readonly href?: (href: string, kind: 'link' | 'image') => string | null | undefined;
  /** Attributes for each block at the top level, such as `lang` and `dir`. */
  readonly attributes?: Readonly<Record<string, string>>;
  /** Renders only the first block, for a row of a list. Default: `false`. */
  readonly first?: boolean;
}

/**
 * @summary The state of one render of a comment, which markdown-it passes to the rules as `env`.
 */
interface ICommentEnv extends IRenderEnv {
  /** The HTML of each placeholder. */
  readonly parts: readonly string[];
  /** The elements of the comment that are not closed, or closed and not opened. Their tags are text. */
  readonly unbalanced: ReadonlySet<string>;
}

/**
 * @summary The HTML elements that a doc comment can use. Others, such as `script`, are shown as text.
 * @type {ReadonlySet<string>}
 */
const FORMATTING = new Set(
  (
    'a abbr b bdi bdo blockquote br caption cite code col colgroup dd del details dfn div dl dt em ' +
    'figcaption figure h4 h5 h6 hr i img ins kbd li mark ol p picture pre q rp rt ruby s samp small ' +
    'source span strong sub summary sup table tbody td tfoot th thead tr u ul var video wbr'
  ).split(' '),
);

/**
 * @summary The formatting elements that have no closing tag.
 * @type {ReadonlySet<string>}
 */
const VOID = new Set(['br', 'col', 'hr', 'img', 'source', 'wbr']);

/**
 * @summary A tag in raw HTML: the slash of a closing tag, and the name.
 * @type {RegExp}
 */
const TAG = /<(\/?)([A-Za-z][\w-]*)\b[^>]*>/g;

/**
 * @summary A placeholder: `{`, a private-use character, the position, and `}`.
 * @type {RegExp}
 */
const PLACEHOLDER = /^\{\uE000(\d+)\}/;

/**
 * @summary Returns the Markdown text that stands for a part of a comment that is HTML already.
 * @param {number} index The position of the part in `parts`.
 * @returns {string} The placeholder.
 * @public
 */
export function commentPlaceholder(index: number): string {
  return `{\uE000${index}}`;
}

/**
 * @summary The inline rule of placeholders.
 * @param {StateInline} state The inline state.
 * @param {boolean} silent `true` to check only.
 * @returns {boolean} `true` when a placeholder starts here.
 */
function placeholderRule(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== 0x7b) {
    return false;
  }
  const match = PLACEHOLDER.exec(state.src.slice(state.pos, state.pos + 16));
  if (match === null) {
    return false;
  }
  if (!silent) {
    state.push('tdc_part', '', 0).content = match[1] as string;
  }
  state.pos += match[0].length;
  return true;
}

/**
 * @summary Writes raw HTML of a comment: the tags of closed formatting elements stay, and others become text.
 * @param {string} content The raw HTML.
 * @param {ICommentEnv} env The state of the render.
 * @returns {string} The HTML.
 */
function formattingOnly(content: string, env: ICommentEnv): string {
  const kept = (name: string): boolean => FORMATTING.has(name) && !env.unbalanced.has(name);
  if ([...content.matchAll(TAG)].some((match) => !kept(match[2] as string))) {
    return escape(content);
  }
  return content;
}

/**
 * @summary Finds the elements whose opening and closing tags do not match in number.
 * @param {readonly Token[]} tokens The tokens of the comment.
 * @returns {Set<string>} The names of the elements.
 */
function unbalancedElements(tokens: readonly Token[]): Set<string> {
  const depth = new Map<string, number>();
  const read = (list: readonly Token[]): void => {
    for (const token of list) {
      if (token.type === 'html_inline' || token.type === 'html_block') {
        for (const match of token.content.matchAll(TAG)) {
          const name = match[2] as string;
          if (!VOID.has(name)) {
            depth.set(name, (depth.get(name) ?? 0) + (match[1] === '/' ? -1 : 1));
          }
        }
      }
      read(token.children ?? []);
    }
  };
  read(tokens);
  return new Set([...depth].filter(([, count]) => count !== 0).map(([name]) => name));
}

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
  md.inline.ruler.after('backticks', 'tdc_part', placeholderRule);
  const rules = md.renderer.rules;
  rules['tdc_part'] = (tokens, index, _options, env: ICommentEnv) =>
    env.parts[Number(tokens[index]?.content)] ?? '';
  rules['softbreak'] = () => ' ';
  // The base rule makes ids for the contents of a document. A comment has none.
  rules['heading_open'] = (tokens, index, options, _env, self) =>
    self.renderToken(tokens, index, options);
  const link = rules['html_inline'];
  rules['html_inline'] = (tokens, index, options, env: ICommentEnv, self) => {
    const content = tokens[index]?.content ?? '';
    const out = formattingOnly(content, env);
    return out === content ? (link?.(tokens, index, options, env, self) ?? out) : out;
  };
  const block = rules['html_block'];
  rules['html_block'] = (tokens, index, options, env: ICommentEnv, self) => {
    const content = tokens[index]?.content ?? '';
    const out = formattingOnly(content, env);
    return out === content ? (block?.(tokens, index, options, env, self) ?? out) : `<p>${out}</p>`;
  };
  instances.set(html, md);
  return md;
}

/**
 * @summary The block tokens that get the class `tdc-md`, so the style sheet can style them wherever a comment is.
 * @type {ReadonlySet<string>}
 */
const STYLED = new Set([
  'bullet_list_open',
  'ordered_list_open',
  'blockquote_open',
  'heading_open',
  'hr',
]);

/**
 * @summary Returns the position after the first block of a list of tokens.
 * @param {readonly Token[]} tokens The tokens.
 * @returns {number} The number of tokens of the first block.
 */
function firstBlockEnd(tokens: readonly Token[]): number {
  let depth = 0;
  for (const [index, token] of tokens.entries()) {
    depth += token.nesting;
    if (depth === 0) {
      return index + 1;
    }
  }
  return tokens.length;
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
    if (token.type === 'heading_open' || token.type === 'heading_close') {
      token.tag = `h${Math.min(6, Number(token.tag.slice(1)) + 3)}`;
    }
    if (STYLED.has(token.type)) {
      token.attrJoin('class', 'tdc-md');
    }
    if (token.level === 0 && token.nesting >= 0 && token.type !== 'html_block') {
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
  const first = tokens.find((token) => token.type === 'inline');
  const children = (first?.children ?? []).map((token) => {
    if (token.type === 'tdc_part') {
      token.content = parts[Number(token.content)] ?? '';
      token.type = 'text';
    } else if (
      token.type === 'html_inline' &&
      !FORMATTING.has(/\w+/.exec(token.content)?.[0] ?? '')
    ) {
      // `Promise<T>` in the text: not an element, so it stays.
      token.type = 'text';
    }
    return token;
  });
  return plainText(children).replace(/\s+/g, ' ').trim();
}
