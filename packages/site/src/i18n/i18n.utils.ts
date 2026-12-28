/**
 * @fileoverview
 * @summary The helpers of the messages and the translations.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { createHash } from 'node:crypto';

import { NODE_KIND, type TInlineNode } from '@tsdocurator/core/doctree';

import { isOtherTag } from '../render-doc/index.ts';
import { COUNTED_BLOCKS } from './i18n.const.ts';

/**
 * @summary Returns the locales to look a UI key up in: the locale, its language, then the source and its language.
 * @param {string} locale The locale, for example `fr-CA`.
 * @param {string} source The source locale.
 * @returns {string[]} The chain, with no repeats, ending with `en`.
 */
export function chainOf(locale: string, source: string): string[] {
  const chain = [
    locale,
    locale.split('-')[0] as string,
    source,
    source.split('-')[0] as string,
    'en',
  ];
  return [...new Set(chain)];
}

/**
 * @summary The hash of a source text: 12 hex digits of its SHA-256.
 * @param {string} text The text.
 * @returns {string} The hash.
 * @public
 */
export function sourceHash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}

/**
 * @summary Returns the key of a text part of a Markdown file.
 * @description The hash of the text is in the key, so two equal parts of a file are one entry.
 * @param {string} path The file, relative to the workspace root.
 * @param {string} text The text part.
 * @returns {string} The key, for example `res:docs/GUIDE.md#3f2a9c01d4e7`.
 * @public
 */
export function resourceKey(path: string, text: string): string {
  return `res:${path}#${sourceHash(text)}`;
}

/**
 * @summary Tells if inline nodes have any text other than white space.
 * @param {readonly TInlineNode[]} nodes The nodes.
 * @returns {boolean} `true` when there is content.
 */
export function hasContent(nodes: readonly TInlineNode[]): boolean {
  return nodes.some((node) => node.kind !== NODE_KIND.TEXT || node.text.trim() !== '');
}

/**
 * @summary Tells if the blocks of a tag have keys with a number.
 * @param {string} name The main name of the tag.
 * @returns {boolean} `true` for a tag whose text the pages show.
 */
export function isCounted(name: string): boolean {
  return COUNTED_BLOCKS.includes(name) || isOtherTag(name);
}

/**
 * @summary Returns the likeness of two sets of words: twice the common words, divided by all words.
 * @param {ReadonlySet<string>} a The words of a text.
 * @param {ReadonlySet<string>} b The words of the other text.
 * @returns {number} From 0, no common word, to 1, the same words.
 */
export function likeness(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let common = 0;
  for (const word of a) {
    common += b.has(word) ? 1 : 0;
  }
  return a.size + b.size === 0 ? 0 : (2 * common) / (a.size + b.size);
}
