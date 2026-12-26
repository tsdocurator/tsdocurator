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

import type { IExampleFile, IResource } from '@tsdocurator/core/model';
import {
  documentHeading,
  documentParts,
  hasPart,
  inlineText,
  partText,
  type IMarkdownTranslation,
} from '@tsdocurator/resources';

import { escapeHtml } from './html.ts';
import type { ITranslator } from './i18n.ts';
import { textDirection } from './webkrnl-i18n.ts';

/**
 * @summary One line of text in the language of the page, or in the source language when it has no translation.
 * @internal
 */
export interface ILineText {
  /** The text, as inline Markdown. */
  readonly markdown: string;
  /** `true` when the text is in the source language and the page is not. */
  readonly fallback: boolean;
}

/**
 * @summary The title parts, by resource: every sidebar shows every title, and to find one reads the whole document.
 * @type {WeakMap<IResource, string | undefined>}
 */
const titles = new WeakMap<IResource, string | undefined>();

/**
 * @summary Returns the title of a resource as the text part that translators see.
 * @param {IResource} resource The resource.
 * @returns {string | undefined} The `title` of the front matter, else the first `#` heading, or `undefined` when the title has nothing to translate, such as a package name or the file name.
 */
function titlePart(resource: IResource): string | undefined {
  if (!titles.has(resource)) {
    const named = resource.meta['title'];
    const title = typeof named === 'string' ? partText(named) : documentHeading(resource.body);
    titles.set(resource, title !== undefined && hasPart(title) ? title : undefined);
  }
  return titles.get(resource);
}

/**
 * @summary Lists the text parts of a resource: its title, then the parts of its body.
 * @param {IResource} resource The resource.
 * @returns {string[]} The parts, each one time.
 * @internal
 */
export function resourceParts(resource: IResource): string[] {
  const title = titlePart(resource);
  return [
    ...new Set([
      ...(title === undefined ? [] : [title]),
      ...documentParts(resource.body, { dropTitle: true }),
    ]),
  ];
}

/**
 * @summary Returns the title of an example file, without the word "Examples" at its start: the section has that title.
 * @param {IExampleFile} file The file.
 * @returns {string} The title, in Markdown.
 * @internal
 */
export function exampleFileTitle(file: IExampleFile): string {
  return file.title.replace(/^examples?\s*(?::|of|for)?\s+/i, '');
}

/**
 * @summary Lists the text parts of an example file: the titles, the intro, the descriptions and the notes. The code and the output are not text.
 * @param {IExampleFile} file The file.
 * @returns {string[]} The parts, each one time.
 * @internal
 */
export function exampleParts(file: IExampleFile): string[] {
  const line = (text: string): string[] => (hasPart(text) ? [partText(text)] : []);
  return [
    ...new Set([
      ...line(exampleFileTitle(file)),
      ...documentParts(file.intro),
      ...file.examples.flatMap((example) => [
        ...line(example.title),
        ...documentParts(example.description),
        ...documentParts(example.notes ?? ''),
      ]),
    ]),
  ];
}

/**
 * @summary Returns the title of a resource in the language of the page.
 *
 * @description
 * The title comes from the whole-file translation, else from the catalog, else from the
 * source. A title that is a file name has no translation and is no fallback.
 *
 * @example
 * Example 1: The title for a list
 * ```ts
 * resourceTitle(site.i18n, page.resource).text;
 * ```
 *
 * @example
 * Example 2: The title in the source locale
 * ```ts
 * resourceTitle(createTranslator({ locale: 'en', source: 'en' }), resource).lang; // undefined
 * ```
 *
 * @param {ITranslator} i18n The translations.
 * @param {IResource} resource The resource.
 * @returns {ITitleText} The title, and its language when it is not the language of the page.
 *
 * @internal
 */
export function resourceTitle(i18n: ITranslator, resource: IResource): ITitleText {
  if (i18n.locale === i18n.source) {
    return { text: resource.title };
  }
  const file = resource.translations[i18n.locale];
  if (file !== undefined) {
    return { text: file.title };
  }
  const part = titlePart(resource);
  if (part === undefined) {
    return { text: resource.title };
  }
  const text = i18n.markdown(resource.path, part);
  return text === undefined
    ? { text: resource.title, lang: i18n.source }
    : { text: inlineText(text) };
}

/**
 * @summary A title in plain text.
 * @internal
 */
export interface ITitleText {
  /** The text. */
  readonly text: string;
  /** The language of the text, when it is not the language of the page. */
  readonly lang?: string;
}

/**
 * @summary Writes the attributes of a text in another language than the page.
 * @param {string | undefined} lang The language, or `undefined` for the language of the page.
 * @returns {string} ` lang="en" dir="ltr"`, or `''`.
 * @internal
 */
export function langAttributes(lang: string | undefined): string {
  return lang === undefined ? '' : ` lang="${escapeHtml(lang)}" dir="${textDirection(lang)}"`;
}

/**
 * @summary Writes a title as HTML, with its language when it is not the language of the page.
 * @param {ITitleText} title The title.
 * @returns {string} The HTML.
 * @internal
 */
export function titleTextHtml(title: ITitleText): string {
  const text = escapeHtml(title.text);
  return title.lang === undefined ? text : `<span${langAttributes(title.lang)}>${text}</span>`;
}

/**
 * @summary Returns one line of a Markdown file in the language of the page, such as the title of an example.
 * @param {ITranslator} i18n The translations.
 * @param {string} path The file, relative to the workspace root.
 * @param {string} markdown The line, as inline Markdown.
 * @returns {ILineText} The line.
 * @internal
 */
export function lineText(i18n: ITranslator, path: string, markdown: string): ILineText {
  if (i18n.locale === i18n.source || !hasPart(markdown)) {
    return { markdown, fallback: false };
  }
  const text = i18n.markdown(path, partText(markdown));
  return text === undefined ? { markdown, fallback: true } : { markdown: text, fallback: false };
}

/**
 * @summary Makes the option of `renderMarkdown` that translates the parts of a file.
 * @param {ITranslator} i18n The translations.
 * @param {string} path The file, relative to the workspace root.
 * @returns {IMarkdownTranslation | undefined} The option, or `undefined` in the source locale.
 * @internal
 */
export function markdownTranslation(
  i18n: ITranslator,
  path: string,
): IMarkdownTranslation | undefined {
  if (i18n.locale === i18n.source) {
    return undefined;
  }
  return {
    of: (text) => i18n.markdown(path, text),
    attributes: { lang: i18n.source, dir: textDirection(i18n.source) },
    note: i18n.text('doc.untranslated'),
  };
}

/**
 * @summary Writes the attributes of a whole part that is in the source language: the language, the direction and the note.
 * @param {ITranslator} i18n The translations.
 * @returns {string} The attributes, with a space before them.
 * @internal
 */
export function fallbackAttributes(i18n: ITranslator): string {
  return `${langAttributes(i18n.source)} data-untranslated="${escapeHtml(i18n.text('doc.untranslated'))}"`;
}
