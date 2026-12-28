/**
 * @fileoverview
 * @summary The helpers of the badges and the tags of a comment.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { NODE_KIND, TAG, type IBlockTagNode, type IDocComment } from '@tsdocurator/core/doctree';

import { blocksOf, summaryText } from '../render-doc/index.ts';
import { OBJECT_TEXT } from './doc-blocks.const.ts';

/**
 * @summary Returns the text of `@since` in a comment.
 * @param {IDocComment | undefined} doc The comment.
 * @returns {string | undefined} The version, or `undefined` when the comment has none.
 */
export function sinceOf(doc: IDocComment | undefined): string | undefined {
  const [block] = blocksOf(doc, TAG.SINCE);
  const text =
    block === undefined
      ? ''
      : summaryText({
          kind: NODE_KIND.DOC_COMMENT,
          body: block.content,
          blocks: [],
          range: block.range,
        });
  return text === '' ? undefined : text;
}

/**
 * @summary Returns the text of the type or the value in braces at the start of a tag.
 * @description
 * In `@throws {TypeError}` the braces are not a part of the text. In `@defaultValue {5}` they are not
 * either, but `@defaultValue { size: 5 }` is an object, so its braces stay.
 * @param {IBlockTagNode} block The tag.
 * @returns {string} The text, or `''` when the tag has no braces.
 */
export function bracedText(block: IBlockTagNode): string {
  const text = block.type?.text;
  if (text === undefined || block.canonicalName !== TAG.DEFAULT_VALUE || !OBJECT_TEXT.test(text)) {
    return text ?? '';
  }
  return text === '' ? '{}' : `{ ${text} }`;
}

/**
 * @summary Returns the title of a tag that has no message: `rateLimit` gives "Rate limit".
 * @description A project can have any tag, so the catalogs have no translation of it.
 * @param {string} name The main name of the tag.
 * @returns {string} The title.
 */
export function tagTitle(name: string): string {
  const words = name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase();
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}
