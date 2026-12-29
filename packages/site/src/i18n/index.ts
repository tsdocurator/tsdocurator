/**
 * @fileoverview
 * @summary Translation of the site (P-019): the UI messages, the translated doc comments, and the catalogs that `tsdocurator i18n extract` writes.
 * @description
 * The site has two kinds of text, and each has its own catalog section:
 *
 * | Text     | Keys                                   | Format                  | Source of the text                       |
 * | -------- | -------------------------------------- | ----------------------- | ---------------------------------------- |
 * | UI       | `site.*`, `nav.*`, `kind.*` and others | ICU MessageFormat       | `i18n/<locale>.json` of this package, then the `ui` section of the project catalog |
 * | Content  | `sym:<ref>#summary`, `#param:<name>` … | doc-comment text        | the `content` section of the project catalog |
 * | Content  | `res:<path>#<hash>`                    | inline Markdown         | the same section: the parts of resources and examples |
 *
 * A content entry is the text of a comment, not an ICU message. Such a text has many `{@link …}`
 * braces, and in ICU a translator must escape each one. A translated part keeps its links. Each
 * link tag takes the target of the link tag in the source with the same reference text. A content
 * entry has the source text and its hash, so a changed source makes the translation stale. For a
 * missing or stale translation, the page shows the source text, with its language and a "not
 * translated" note.
 *
 * ```text
 *   catalog (fr.json)                         page (fr)
 *   ui:      { "nav.tree": "Arbre" }     -->  t('nav.tree')                 "Arbre"
 *   content: { "sym:@fx/lib:Queue#summary":
 *              { source, hash, text } }  -->  docOf(Queue).body            translated nodes
 * ```
 *
 * @example
 * Make the translator of a locale
 * ```ts
 * const i18n = createTranslator({ locale: 'fr', source: 'en', catalog });
 * i18n.t('nav.tree'); // 'Arbre'
 * ```
 * @author MathAid
 */

export { MessageError } from './i18n.error.ts';
export { builtInMessages, commentParts, createTranslator, extractCatalog } from './i18n.ts';
export { resourceKey, sourceHash } from './i18n.utils.ts';
export type {
  ICatalog,
  ICommentPart,
  IContentEntry,
  IContentSource,
  IExtractReport,
  ITranslator,
  ITranslatorOptions,
} from './i18n.types.ts';
