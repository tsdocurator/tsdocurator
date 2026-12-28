/**
 * @fileoverview
 * @summary Renders the Markdown of a resource as HTML, with heading ids, rewritten local links, `{@link}` tags and the code and table markup of the site.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type Token from 'markdown-it/lib/token.mjs';

import {
  ADDRESS_KIND,
  HTML_ADDRESS,
  TOKEN_TYPE,
} from '../markdown-parser/markdown-parser.const.ts';
import { markdownIt } from '../markdown-parser/markdown-parser.ts';
import type { IReferenceMeta, IRenderEnv } from '../markdown-parser/markdown-parser.types.ts';
import {
  plainText,
  referenceHtml,
  rewriteAddresses,
} from '../markdown-parser/markdown-parser.utils.ts';
import { alignHeadings, translateTokens } from '../translate/index.ts';
import { HTML_REFERENCE } from './markdown.const.ts';
import type {
  IMarkdownLink,
  IMarkdownOptions,
  IMarkdownReference,
  IMarkdownScan,
  IRenderedMarkdown,
} from './markdown.types.ts';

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
  if (first?.type === TOKEN_TYPE.HEADING_OPEN && first.tag === 'h1') {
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
        kind: (match[1] as string).toLowerCase() === 'src' ? ADDRESS_KIND.IMAGE : ADDRESS_KIND.LINK,
        line,
      });
    }
  };
  const walk = (list: readonly Token[], line: number): void => {
    for (const token of list) {
      const at = token.map === null ? line : token.map[0] + 1;
      if (token.type === TOKEN_TYPE.LINK_OPEN) {
        links.push({ href: token.attrGet('href') ?? '', kind: ADDRESS_KIND.LINK, line: at });
      } else if (token.type === TOKEN_TYPE.IMAGE) {
        links.push({ href: token.attrGet('src') ?? '', kind: ADDRESS_KIND.IMAGE, line: at });
      } else if (token.type === TOKEN_TYPE.HTML_BLOCK || token.type === TOKEN_TYPE.HTML_INLINE) {
        html(token.content, at);
      } else if (token.type === TOKEN_TYPE.REFERENCE) {
        references.push({ target: (token.meta as IReferenceMeta).target, line: at });
      }
      if (token.children !== null) {
        walk(token.children, at);
      }
    }
  };
  walk(tokens, 1);
  const first = tokens.findIndex(
    (token) => token.type === TOKEN_TYPE.HEADING_OPEN && token.tag === 'h1',
  );
  const title = first < 0 ? undefined : plainText(tokens[first + 1]?.children ?? []);
  return { links, references, ...(title === undefined ? {} : { title }) };
}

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
 * htmlLinks('<img src="hero.png" alt="">').links[0]; // { href: 'hero.png', kind: ADDRESS_KIND.IMAGE, line: 1 }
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
      kind: (match[1] as string).toLowerCase() === 'src' ? ADDRESS_KIND.IMAGE : ADDRESS_KIND.LINK,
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
