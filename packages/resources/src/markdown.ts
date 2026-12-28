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

import MarkdownIt from 'markdown-it';
import { unescapeAll } from 'markdown-it/lib/common/utils.mjs';
import type StateInline from 'markdown-it/lib/rules_inline/state_inline.mjs';
import type Token from 'markdown-it/lib/token.mjs';

import { escape } from './escape.ts';
import { highlightCode } from './highlight.ts';
import {
  alignHeadings,
  translateTokens,
  type IHeadingMeta,
  type IMarkdownPartCount,
  type IMarkdownTranslation,
} from './translate.ts';

/**
 * @summary One heading of a rendered document, for the table of contents.
 * @public
 */
export interface IMarkdownHeading {
  /** The level, 1 to 6. */
  readonly level: number;
  /** The id of the heading element. */
  readonly id: string;
  /** The text of the heading, without Markdown. */
  readonly text: string;
  /** `true` for a heading in the source language, in a document that has translations. */
  readonly untranslated?: boolean;
}

/**
 * @summary A local or remote address in a Markdown document.
 * @public
 */
export interface IMarkdownLink {
  /** The address as written. */
  readonly href: string;
  /** `link` for a link, `image` for an image or another embedded file. */
  readonly kind: 'link' | 'image';
  /** The line of the document, from 1. */
  readonly line: number;
}

/**
 * @summary A `{@link}` tag of a Markdown document.
 * @public
 */
export interface IMarkdownReference {
  /** The reference, such as `Queue#peek`. */
  readonly target: string;
  /** The line of the document, from 1. */
  readonly line: number;
}

/**
 * @summary The options of {@linkcode renderMarkdown}.
 * @public
 */
export interface IMarkdownOptions {
  /**
   * Rewrites the address of a link or an image. Return `undefined` to keep it, or `null`
   * when the target is not on the site: a link becomes text, an image its alternative text.
   */
  readonly href?: (href: string, kind: 'link' | 'image') => string | null | undefined;
  /** Gives the address of the target of a `{@link}` tag, or `undefined` when it does not resolve. */
  readonly reference?: (target: string) => string | undefined;
  /** Keeps the HTML of the document. Default: `true`, for repository content (A-09). */
  readonly html?: boolean;
  /** Leaves out a `#` heading at the start of the document; the page shows the title itself. Default: `false`. */
  readonly dropTitle?: boolean;
  /** Ids that the page uses already, so the heading ids do not repeat them. */
  readonly reservedIds?: readonly string[];
  /** A text before each heading id, for a document that is only a part of a page. Default: none. */
  readonly idPrefix?: string;
  /** The translations of the text parts of the document (M8.3). Default: none. */
  readonly translation?: IMarkdownTranslation;
  /** The headings of the source, for a whole-file translation: the same headings get the same ids. */
  readonly sourceHeadings?: readonly IMarkdownHeading[];
}

/**
 * @summary A rendered Markdown document.
 * @public
 */
export interface IRenderedMarkdown {
  /** The HTML. */
  readonly html: string;
  /** The headings, in order, with their ids. */
  readonly headings: readonly IMarkdownHeading[];
  /** The text of the `#` heading at the start, when there is one. */
  readonly title?: string;
  /** The targets of the `{@link}` tags that did not resolve. */
  readonly unresolved: readonly string[];
  /** The numbers of translated and other text parts, when the options have a translation. */
  readonly parts?: IMarkdownPartCount;
}

/**
 * @summary The state of one render, which markdown-it passes to the rules as `env`.
 * @internal
 */
export interface IRenderEnv {
  /** The options of the render. */
  readonly options: IMarkdownOptions;
  /** The ids used so far, with the number of times. */
  readonly ids: Map<string, number>;
  /** The headings so far. */
  readonly headings: IMarkdownHeading[];
  /** The unresolved references so far. */
  readonly unresolved: string[];
}

/**
 * @summary The data of a `{@link}` token.
 */
interface IReferenceMeta {
  /** `link`, `linkcode` or `linkplain`. */
  readonly tag: string;
  /** The reference. */
  readonly target: string;
  /** The text of the link, when the tag has one. */
  readonly label?: string;
}

/**
 * @summary The data of a link token that the renderer turned into text.
 */
interface ILinkMeta {
  /** `true` when the site does not have the target of the link. */
  readonly unlinked?: boolean;
}

/**
 * @summary A `{@link}` tag: the tag name, the target, and the text after `|` or a space.
 * @type {RegExp}
 */
const REFERENCE =
  /^\{@(link|linkcode|linkplain)\s+([^\s|}]+)(?:\s*\|\s*([^}]*?)|\s+([^}]*?))?\s*\}/;

/**
 * @summary An `src` or `href` attribute in raw HTML.
 * @type {RegExp}
 */
const HTML_ADDRESS = /\b(src|href)(\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi;

/**
 * @summary Makes the id of a heading as GitHub does: lowercase, punctuation removed, spaces as `-`.
 *
 * @description
 * Letters, numbers, marks, `_` and `-` stay. So `2.2 Which features?` becomes
 * `22-which-features`, and links that work on GitHub work on the site too.
 *
 * @example
 * Example 1: A numbered heading
 * ```ts
 * slugify('2.2 Which Javadoc features to copy'); // '22-which-javadoc-features-to-copy'
 * ```
 *
 * @example
 * Example 2: Code and other scripts
 * ```ts
 * slugify('The `Queue` class'); // 'the-queue-class'
 * slugify('Démarrer'); // 'démarrer'
 * ```
 *
 * @param {string} text The text of the heading.
 * @returns {string} The id, without the number that makes a repeated id unique.
 *
 * @public
 */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\p{Pc}\- ]/gu, '')
    .replace(/ /g, '-');
}

/**
 * @summary Returns the plain text of inline tokens. An image gives its alternative text.
 * @param {readonly Token[]} tokens The children of an inline token.
 * @returns {string} The text.
 * @internal
 */
export function plainText(tokens: readonly Token[]): string {
  return tokens
    .map((token) => {
      if (token.type === 'text' || token.type === 'code_inline') {
        return token.content;
      }
      if (token.type === 'tdc_reference') {
        const meta = token.meta as IReferenceMeta;
        return meta.label ?? meta.target;
      }
      if (token.type === 'image') {
        return plainText(token.children ?? []);
      }
      if (token.type === 'softbreak' || token.type === 'hardbreak') {
        return ' ';
      }
      if (token.type === 'html_inline') {
        // A heading can be a logo, for example in a `<picture>` with an image for dark colors.
        const alt = /^<img\s[^>]*?\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(token.content);
        return unescapeAll(alt?.[1] ?? alt?.[2] ?? '');
      }
      return '';
    })
    .join('');
}

/**
 * @summary The inline rule of `{@link}` tags. Code spans come first, so a tag in backticks stays text.
 * @param {StateInline} state The inline state.
 * @param {boolean} silent `true` to check only.
 * @returns {boolean} `true` when a tag starts here.
 */
function referenceRule(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== 0x7b) {
    return false;
  }
  const match = REFERENCE.exec(state.src.slice(state.pos));
  if (match === null) {
    return false;
  }
  if (!silent) {
    const token = state.push('tdc_reference', '', 0);
    const label = (match[3] ?? match[4])?.trim();
    token.meta = {
      tag: match[1] as string,
      target: match[2] as string,
      ...(label === undefined || label === '' ? {} : { label }),
    } satisfies IReferenceMeta;
  }
  state.pos += match[0].length;
  return true;
}

/**
 * @summary Writes a `{@link}` tag: a link, or text when the reference has no target.
 * @param {IReferenceMeta} meta The parts of the tag.
 * @param {string | undefined} href The URL.
 * @returns {string} The HTML.
 */
function referenceHtml(meta: IReferenceMeta, href: string | undefined): string {
  const text = escape(meta.label ?? meta.target);
  // A symbol name keeps the order of its characters in right-to-left text.
  const plain = meta.label === undefined ? `<bdi>${text}</bdi>` : text;
  const inner = meta.tag === 'linkcode' ? `<code>${text}</code>` : plain;
  return href === undefined
    ? `<span class="tdc-unlinked">${inner}</span>`
    : `<a href="${escape(href)}">${inner}</a>`;
}

/**
 * @summary Writes the local addresses of raw HTML for a page.
 * @param {string} html The HTML.
 * @param {Pick<IMarkdownOptions, 'href'>} options How to find an address.
 * @returns {string} The HTML.
 */
function rewriteAddresses(html: string, options: Pick<IMarkdownOptions, 'href'>): string {
  return html.replace(
    HTML_ADDRESS,
    (all, name: string, equals: string, double?: string, single?: string) => {
      const value = double ?? single ?? '';
      const kind = name.toLowerCase() === 'src' ? 'image' : 'link';
      const next = options.href?.(value, kind);
      // Raw HTML is the author's: an address that the site does not have stays as written.
      return next === undefined || next === null ? all : `${name}${equals}"${escape(next)}"`;
    },
  );
}

/**
 * @summary Makes a markdown-it instance with the rules of tsdocurator.
 * @param {boolean} html Keeps raw HTML.
 * @returns {MarkdownIt} The instance.
 * @internal
 */
export function createMarkdownIt(html: boolean): MarkdownIt {
  const md = new MarkdownIt('default', { html, linkify: false, typographer: false });
  md.inline.ruler.after('backticks', 'tdc_reference', referenceRule);
  const rules = md.renderer.rules;

  rules['tdc_reference'] = (tokens, index, _options, env: IRenderEnv) => {
    const meta = tokens[index]?.meta as IReferenceMeta;
    const href = env.options.reference?.(meta.target);
    if (href === undefined) {
      env.unresolved.push(meta.target);
    }
    return referenceHtml(meta, href);
  };

  // A link to a file that the site does not have becomes text, as an unresolved
  // reference of a doc comment does; its closing token is marked too.
  rules['link_open'] = (tokens, index, options, env: IRenderEnv, self) => {
    const token = tokens[index] as Token;
    const href = token.attrGet('href');
    const next = href === null ? undefined : env.options.href?.(href, 'link');
    if (next === null) {
      const close = tokens.findIndex((each, at) => at > index && each.type === 'link_close');
      if (close >= 0) {
        (tokens[close] as Token).meta = { unlinked: true } satisfies ILinkMeta;
      }
      return '<span class="tdc-unlinked">';
    }
    if (next !== undefined) {
      token.attrSet('href', next);
    }
    return self.renderToken(tokens, index, options);
  };
  rules['link_close'] = (tokens, index, options, _env, self) =>
    (tokens[index]?.meta as ILinkMeta | null)?.unlinked === true
      ? '</span>'
      : self.renderToken(tokens, index, options);

  const image = rules['image'];
  rules['image'] = (tokens, index, options, env: IRenderEnv, self) => {
    const token = tokens[index] as Token;
    const src = token.attrGet('src');
    const next = src === null ? undefined : env.options.href?.(src, 'image');
    if (next === null) {
      return escape(plainText(token.children ?? []));
    }
    if (next !== undefined) {
      token.attrSet('src', next);
    }
    token.attrSet('loading', 'lazy');
    return image === undefined
      ? self.renderToken(tokens, index, options)
      : image(tokens, index, options, env, self);
  };

  rules['html_block'] = (tokens, index, _options, env: IRenderEnv) =>
    rewriteAddresses(tokens[index]?.content ?? '', env.options);
  rules['html_inline'] = (tokens, index, _options, env: IRenderEnv) =>
    rewriteAddresses(tokens[index]?.content ?? '', env.options);

  const code = (content: string, language: string): string =>
    `<pre class="tdc-code" tabindex="0"${language === '' ? '' : ` data-language="${escape(language)}"`}><code>${highlightCode(content, language)}</code></pre>\n`;
  rules['fence'] = (tokens, index) => {
    const token = tokens[index] as Token;
    return code(token.content, token.info.trim().split(/\s+/)[0] ?? '');
  };
  rules['code_block'] = (tokens, index) => code(tokens[index]?.content ?? '', '');

  rules['table_open'] = (tokens, index, _options, _env, self) =>
    `<div class="tdc-table-wrap" tabindex="0"${self.renderAttrs(tokens[index] as Token)}><table class="tdc-table">\n`;
  rules['table_close'] = () => '</table></div>\n';

  rules['heading_open'] = (tokens, index, options, env: IRenderEnv, self) => {
    const token = tokens[index] as Token;
    const meta = token.meta as IHeadingMeta | null;
    const text = plainText(tokens[index + 1]?.children ?? []);
    const base = `${env.options.idPrefix ?? ''}${slugify(meta?.source ?? text) || 'section'}`;
    const push = (id: string): string => {
      const mark = meta?.untranslated === true ? { untranslated: true } : {};
      // The id comes first: the layouts look for `<h2 id="`.
      token.attrs = [['id', id], ...(token.attrs ?? [])];
      env.headings.push({ level: Number(token.tag.slice(1)), id, text, ...mark });
      return self.renderToken(tokens, index, options);
    };
    if (meta?.id !== undefined) {
      // A whole-file translation: the id of the source, and the id of the translated text
      // beside it, because links between translated files use that one.
      const alias = env.ids.has(base)
        ? ''
        : `<span class="tdc-anchor" id="${escape(base)}"></span>`;
      env.ids.set(base, env.ids.get(base) ?? 0);
      return `${push(meta.id)}${alias}`;
    }
    // GitHub adds -1, -2 and so on to an id that the page has already.
    let id = base;
    if (env.ids.has(base)) {
      let count = env.ids.get(base) ?? 0;
      do {
        count += 1;
        id = `${base}-${count}`;
      } while (env.ids.has(id));
      env.ids.set(base, count);
    }
    env.ids.set(id, env.ids.get(id) ?? 0);
    return push(id);
  };
  return md;
}

/**
 * @summary The markdown-it instances, with and without raw HTML.
 * @type {Map<boolean, MarkdownIt>}
 */
const instances = new Map<boolean, MarkdownIt>();

/**
 * @summary Returns the shared markdown-it instance for an HTML setting.
 * @param {boolean} html Keeps raw HTML.
 * @returns {MarkdownIt} The instance.
 * @internal
 */
export function markdownIt(html: boolean): MarkdownIt {
  let md = instances.get(html);
  if (md === undefined) {
    md = createMarkdownIt(html);
    instances.set(html, md);
  }
  return md;
}

/**
 * @summary Renders Markdown as the HTML of a page.
 *
 * @description
 * The function returns the HTML, the headings with their ids for the table of contents,
 * the text of the first `#` heading, and the `{@link}` targets that did not resolve. The
 * caller decides the addresses: `href` maps a local file to its page or its copy, and
 * `reference` maps a `{@link}` target to the page of the symbol.
 *
 * @example
 * Example 1: A guide with its title shown by the page
 * ```ts
 * const page = renderMarkdown('# Start\n\n## Install\n', { dropTitle: true });
 * page.title; // 'Start'
 * page.headings; // [{ level: 2, id: 'install', text: 'Install' }]
 * ```
 *
 * @example
 * Example 2: Links to symbols
 * ```ts
 * renderMarkdown('See {@link Queue}.', { reference: (target) => `api/${target}.html` }).html;
 * // '<p>See <a href="api/Queue.html">Queue</a>.</p>\n'
 * ```
 *
 * @example
 * Example 3: A document with translated parts
 * ```ts
 * const translation = { of: (text) => french.get(text), attributes: { lang: 'en' }, note: 'Non traduit' };
 * renderMarkdown('## Install\n\nRun it.\n', { translation }).parts; // { translated: 1, untranslated: 1 }
 * ```
 *
 * @param {string} source The Markdown, without front matter.
 * @param {IMarkdownOptions} [options] The addresses and the settings.
 * @returns {IRenderedMarkdown} The HTML, the headings, the title and the unresolved references.
 *
 * @public
 */
export function renderMarkdown(source: string, options: IMarkdownOptions = {}): IRenderedMarkdown {
  const md = markdownIt(options.html ?? true);
  const env: IRenderEnv = {
    options,
    ids: new Map((options.reservedIds ?? []).map((id) => [id, 0])),
    headings: [],
    unresolved: [],
  };
  const tokens = md.parse(source, env);
  let title: string | undefined;
  const first = tokens[0];
  if (first?.type === 'heading_open' && first.tag === 'h1') {
    title = plainText(tokens[1]?.children ?? []);
    if (options.dropTitle === true) {
      tokens.splice(0, 3);
    }
  }
  if (options.sourceHeadings !== undefined && alignHeadings(tokens, options.sourceHeadings)) {
    for (const heading of options.sourceHeadings) {
      env.ids.set(heading.id, 0);
    }
  }
  const parts =
    options.translation === undefined
      ? undefined
      : translateTokens(tokens, env, options.translation);
  const html = md.renderer.render(tokens, md.options, env);
  return {
    html,
    headings: env.headings,
    ...(title === undefined ? {} : { title }),
    unresolved: env.unresolved,
    ...(parts === undefined ? {} : { parts }),
  };
}

/**
 * @summary Lists the addresses and the `{@link}` tags of a Markdown document, with their lines.
 *
 * @description
 * The function reads links, images, and the `src` and `href` attributes of raw HTML. Code
 * spans and code fences are not read. Discovery uses it to find the files that a resource
 * links to.
 *
 * @example
 * Example 1: The local files of a README
 * ```ts
 * markdownLinks('![Logo](logo.png) [Guide](docs/guide.md)').links.map((link) => link.href);
 * // ['logo.png', 'docs/guide.md']
 * ```
 *
 * @example
 * Example 2: The references
 * ```ts
 * markdownLinks('Use {@link Queue}.').references; // [{ target: 'Queue', line: 1 }]
 * ```
 *
 * @param {string} source The Markdown, without front matter.
 * @returns {IMarkdownScan} The addresses and the references.
 *
 * @public
 */
export function markdownLinks(source: string): IMarkdownScan {
  const tokens = markdownIt(true).parse(source, {
    options: {},
    ids: new Map(),
    headings: [],
    unresolved: [],
  } satisfies IRenderEnv);
  const links: IMarkdownLink[] = [];
  const references: IMarkdownReference[] = [];
  const html = (content: string, line: number): void => {
    for (const match of content.matchAll(HTML_ADDRESS)) {
      links.push({
        href: match[3] ?? match[4] ?? '',
        kind: (match[1] as string).toLowerCase() === 'src' ? 'image' : 'link',
        line,
      });
    }
  };
  const walk = (list: readonly Token[], line: number): void => {
    for (const token of list) {
      const at = token.map === null ? line : token.map[0] + 1;
      if (token.type === 'link_open') {
        links.push({ href: token.attrGet('href') ?? '', kind: 'link', line: at });
      } else if (token.type === 'image') {
        links.push({ href: token.attrGet('src') ?? '', kind: 'image', line: at });
      } else if (token.type === 'html_block' || token.type === 'html_inline') {
        html(token.content, at);
      } else if (token.type === 'tdc_reference') {
        references.push({ target: (token.meta as IReferenceMeta).target, line: at });
      }
      if (token.children !== null) {
        walk(token.children, at);
      }
    }
  };
  walk(tokens, 1);
  const first = tokens.findIndex((token) => token.type === 'heading_open' && token.tag === 'h1');
  const title = first < 0 ? undefined : plainText(tokens[first + 1]?.children ?? []);
  return { links, references, ...(title === undefined ? {} : { title }) };
}

/**
 * @summary A `{@link}` tag anywhere in HTML text.
 * @type {RegExp}
 */
const HTML_REFERENCE = new RegExp(REFERENCE.source.slice(1), 'g');

/**
 * @summary Returns the addresses and the `{@link}` tags of an HTML file, such as a landing page.
 *
 * @description
 * It reads the `src` and `href` attributes, as {@linkcode markdownLinks} does for the raw
 * HTML of a Markdown file. {@linkcode renderHtml} writes the same addresses for a page.
 *
 * @example
 * Example 1: The picture of a landing page
 * ```ts
 * htmlLinks('<img src="hero.png" alt="">').links[0]; // { href: 'hero.png', kind: 'image', line: 1 }
 * ```
 *
 * @example
 * Example 2: A symbol
 * ```ts
 * htmlLinks('<p>\n{@link Queue the queue}</p>').references; // [{ target: 'Queue', line: 2 }]
 * ```
 *
 * @param {string} source The HTML.
 * @returns {IMarkdownScan} The addresses and the references, with their lines.
 *
 * @public
 */
export function htmlLinks(source: string): IMarkdownScan {
  const lineAt = (index: number): number => source.slice(0, index).split('\n').length;
  return {
    links: [...source.matchAll(HTML_ADDRESS)].map((match) => ({
      href: match[3] ?? match[4] ?? '',
      kind: (match[1] as string).toLowerCase() === 'src' ? 'image' : 'link',
      line: lineAt(match.index),
    })),
    references: [...source.matchAll(HTML_REFERENCE)].map((match) => ({
      target: match[2] as string,
      line: lineAt(match.index),
    })),
  };
}

/**
 * @summary Writes the HTML of a file for a page: the local addresses and the `{@link}` tags become links of the site.
 *
 * @description
 * The rest of the HTML stays as it is: the file belongs to the owner of the site, like its
 * CSS file. An address that the site does not have stays as written.
 *
 * @example
 * Example 1: A link to a document
 * ```ts
 * renderHtml('<a href="GUIDE.md">Start</a>', { href: () => 'resources/docs/GUIDE.html' });
 * // '<a href="resources/docs/GUIDE.html">Start</a>'
 * ```
 *
 * @example
 * Example 2: A link to a symbol
 * ```ts
 * renderHtml('{@link Queue}', { reference: () => 'api/Queue.html' });
 * // '<a href="api/Queue.html"><bdi>Queue</bdi></a>'
 * ```
 *
 * @param {string} source The HTML.
 * @param {Pick<IMarkdownOptions, 'href' | 'reference'>} options How to find an address and a symbol.
 * @returns {string} The HTML.
 *
 * @public
 */
export function renderHtml(
  source: string,
  options: Pick<IMarkdownOptions, 'href' | 'reference'>,
): string {
  return rewriteAddresses(source, options).replace(
    HTML_REFERENCE,
    (_all, tag: string, target: string, afterBar?: string, afterSpace?: string) => {
      const label = (afterBar ?? afterSpace)?.trim() ?? '';
      return referenceHtml(
        { tag, target, ...(label === '' ? {} : { label }) },
        options.reference?.(target),
      );
    },
  );
}

/**
 * @summary The result of {@linkcode markdownLinks}.
 * @public
 */
export interface IMarkdownScan {
  /** The addresses of links, images and raw HTML. */
  readonly links: readonly IMarkdownLink[];
  /** The `{@link}` tags. */
  readonly references: readonly IMarkdownReference[];
  /** The text of the first `#` heading, when there is one. */
  readonly title?: string;
}
