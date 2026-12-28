/**
 * @fileoverview
 * @summary The translation of Markdown files: the parts that `i18n extract` lists, and the texts and marks that the pages show (milestone M8.3).
 * @description
 * A resource has two kinds of translation, and an example file has the second one:
 *
 * ```text
 *   docs/GUIDE.fr.md                       the whole file: the page shows it as it is
 *   fr.json  res:docs/GUIDE.md#3f2a9c01d4e7  one text part: a heading, a paragraph, a list item, a cell
 * ```
 *
 * The key of a part has the hash of its text, so the same text in one file is one entry, and
 * a part that changed has a new key. `extractCatalog` moves the old translation to the new
 * key as stale when the two texts are alike.
 *
 * @example
 * The texts of a resource for a translator
 * ```ts
 * resourceParts(resource).map((text) => resourceKey(resource.path, text));
 * ```
 * @author MathAid
 */

export {
  exampleFileTitle,
  exampleParts,
  fallbackAttributes,
  langAttributes,
  lineText,
  markdownTranslation,
  resourceParts,
  resourceTitle,
  titleTextHtml,
} from './resource-i18n.ts';
export type { ILineText, ITitleText } from './resource-i18n.types.ts';
