/**
 * @fileoverview
 * @summary The helpers of the Markdown parser.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { unescapeAll } from 'markdown-it/lib/common/utils.mjs';
import type StateInline from 'markdown-it/lib/rules_inline/state_inline.mjs';
import type Token from 'markdown-it/lib/token.mjs';

import type { IMarkdownOptions } from '../markdown/markdown.types.ts';
import { escape } from '../resources.utils.ts';
import { ADDRESS_KIND, HTML_ADDRESS, REFERENCE, TOKEN_TYPE } from './markdown-parser.const.ts';
import type { IReferenceMeta } from './markdown-parser.types.ts';

/**
 * @summary Returns the plain text of inline tokens. An image gives its alternative text.
 * @param {readonly Token[]} tokens The children of an inline token.
 * @returns {string} The text.
 * @internal
 */
export function plainText(tokens: readonly Token[]): string {
  return tokens
    .map((token) => {
      if (token.type === TOKEN_TYPE.TEXT || token.type === TOKEN_TYPE.CODE_INLINE) {
        return token.content;
      }
      if (token.type === TOKEN_TYPE.REFERENCE) {
        const meta = token.meta as IReferenceMeta;
        return meta.label ?? meta.target;
      }
      if (token.type === TOKEN_TYPE.IMAGE) {
        return plainText(token.children ?? []);
      }
      if (token.type === 'softbreak' || token.type === 'hardbreak') {
        return ' ';
      }
      if (token.type === TOKEN_TYPE.HTML_INLINE) {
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
export function referenceRule(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== 0x7b) {
    return false;
  }
  const match = REFERENCE.exec(state.src.slice(state.pos));
  if (match === null) {
    return false;
  }
  if (!silent) {
    const token = state.push(TOKEN_TYPE.REFERENCE, '', 0);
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
export function referenceHtml(meta: IReferenceMeta, href: string | undefined): string {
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
export function rewriteAddresses(html: string, options: Pick<IMarkdownOptions, 'href'>): string {
  return html.replace(
    HTML_ADDRESS,
    (all, name: string, equals: string, double?: string, single?: string) => {
      const value = double ?? single ?? '';
      const kind = name.toLowerCase() === 'src' ? ADDRESS_KIND.IMAGE : ADDRESS_KIND.LINK;
      const next = options.href?.(value, kind);
      // Raw HTML is the author's: an address that the site does not have stays as written.
      return next === undefined || next === null ? all : `${name}${equals}"${escape(next)}"`;
    },
  );
}
