/**
 * @fileoverview
 * @summary The constants of the comments of a declaration.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { TAG } from '../../doctree/doctree.const.ts';

/**
 * @summary The tags that mark a doc comment as the overview of a file.
 * @type {RegExp}
 */
export const OVERVIEW_TAG = /@(?:fileoverview|file|overview|module|packageDocumentation)\b/;

/**
 * @summary The tags that give a type or a value, and that can have a text after it.
 * @type {readonly string[]}
 */
export const TYPE_TAGS: readonly string[] = Object.freeze([
  TAG.TYPE,
  TAG.CONSTANT,
  TAG.ENUM,
  TAG.MEMBER,
]);

/**
 * @summary The tags of {@linkcode TYPE_TAGS} that can have the name of the symbol before the text.
 * @type {readonly string[]}
 */
export const NAMED_TYPE_TAGS: readonly string[] = Object.freeze([TAG.CONSTANT, TAG.MEMBER]);

/**
 * @summary The tags with a reference, for a comment that has no tag registry.
 * @type {readonly string[]}
 */
export const REFERENCE_TAGS: readonly string[] = Object.freeze([
  TAG.LINK,
  TAG.LINKCODE,
  TAG.LINKPLAIN,
  TAG.VALUE,
  TAG.INHERIT_DOC,
  TAG.SEE,
  TAG.CANONICAL,
]);
