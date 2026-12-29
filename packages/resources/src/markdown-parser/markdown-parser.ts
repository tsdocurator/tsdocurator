/**
 * @fileoverview
 * @summary The Markdown parser of tsdocurator: markdown-it, with the inline references of doc comments and the layout of the site.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import MarkdownIt from 'markdown-it';
import type Token from 'markdown-it/lib/token.mjs';
import { highlightCode } from '../highlight/index.ts';
import { escape, slugify } from '../resources.utils.ts';
import type { IHeadingMeta } from '../translate/translate.types.ts';
import { ADDRESS_KIND, TOKEN_TYPE } from './markdown-parser.const.ts';
import type { ILinkMeta, IReferenceMeta, IRenderEnv } from './markdown-parser.types.ts';
import {
  plainText,
  referenceHtml,
  referenceRule,
  rewriteAddresses,
} from './markdown-parser.utils.ts';

/**
 * @summary Makes a markdown-it instance with the rules of tsdocurator.
 * @param {boolean} html Keeps raw HTML.
 * @returns {MarkdownIt} The instance.
 * @internal
 */
export function createMarkdownIt(html: boolean): MarkdownIt {
  const md = new MarkdownIt('default', { html, linkify: false, typographer: false });
  md.inline.ruler.after('backticks', TOKEN_TYPE.REFERENCE, referenceRule);
  const rules = md.renderer.rules;

  rules[TOKEN_TYPE.REFERENCE] = (tokens, index, _options, env: IRenderEnv) => {
    const meta = tokens[index]?.meta as IReferenceMeta;
    const href = env.options.reference?.(meta.target);
    if (href === undefined) {
      env.unresolved.push(meta.target);
    }
    return referenceHtml(meta, href);
  };

  // A link to a file that the site does not have becomes text, as an unresolved reference of a doc
  // comment does. Its closing token gets a mark too.
  rules[TOKEN_TYPE.LINK_OPEN] = (tokens, index, options, env: IRenderEnv, self) => {
    const token = tokens[index] as Token;
    const href = token.attrGet('href');
    const next = href === null ? undefined : env.options.href?.(href, ADDRESS_KIND.LINK);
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

  const image = rules[TOKEN_TYPE.IMAGE];
  rules[TOKEN_TYPE.IMAGE] = (tokens, index, options, env: IRenderEnv, self) => {
    const token = tokens[index] as Token;
    const src = token.attrGet('src');
    const next = src === null ? undefined : env.options.href?.(src, ADDRESS_KIND.IMAGE);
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

  rules[TOKEN_TYPE.HTML_BLOCK] = (tokens, index, _options, env: IRenderEnv) =>
    rewriteAddresses(tokens[index]?.content ?? '', env.options);
  rules[TOKEN_TYPE.HTML_INLINE] = (tokens, index, _options, env: IRenderEnv) =>
    rewriteAddresses(tokens[index]?.content ?? '', env.options);

  const code = (content: string, language: string): string =>
    `<pre class="tdc-code" tabindex="0"${language === '' ? '' : ` data-language="${escape(language)}"`}><code>${highlightCode(content, language)}</code></pre>\n`;
  rules[TOKEN_TYPE.FENCE] = (tokens, index) => {
    const token = tokens[index] as Token;
    return code(token.content, token.info.trim().split(/\s+/)[0] ?? '');
  };
  rules[TOKEN_TYPE.CODE_BLOCK] = (tokens, index) => code(tokens[index]?.content ?? '', '');

  rules[TOKEN_TYPE.TABLE_OPEN] = (tokens, index, _options, _env, self) =>
    `<div class="tdc-table-wrap" tabindex="0"${self.renderAttrs(tokens[index] as Token)}><table class="tdc-table">\n`;
  rules['table_close'] = () => '</table></div>\n';

  rules[TOKEN_TYPE.HEADING_OPEN] = (tokens, index, options, env: IRenderEnv, self) => {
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
