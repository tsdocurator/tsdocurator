/**
 * @fileoverview
 * @summary The types of the translation of a document.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary Gives the translations of the text parts of a document, and the marks of the parts that have none.
 * @public
 */
export interface IMarkdownTranslation {
  /** Returns the translation of a text part as inline Markdown, or `undefined` when it has none. */
  readonly of: (text: string) => string | undefined;
  /** The attributes of a part in the source language, such as `lang` and `dir`. */
  readonly attributes: Readonly<Record<string, string>>;
  /** The note of a part in the source language, such as `Not translated`. */
  readonly note: string;
}

/**
 * @summary The numbers of translated and other text parts of a rendered document.
 * @public
 */
export interface IMarkdownPartCount {
  /** The parts that have a translation. */
  readonly translated: number;
  /** The parts that show the source text. */
  readonly untranslated: number;
}

/**
 * @summary The data of a heading for the renderer. It is on the opening token of the heading.
 * @internal
 */
export interface IHeadingMeta {
  /** The source text of a translated heading: its id comes from it, so links to it work in every language. */
  readonly source?: string;
  /** `true` for a heading in the source language, in a document that has translations. */
  readonly untranslated?: boolean;
  /** The id of the same heading of the source document, for a whole-file translation. */
  readonly id?: string;
}

/**
 * @summary The label of a `{@link}` token.
 */
export interface ILabelMeta {
  /** The text of the link, when the tag has one. */
  readonly label?: string;
}

/**
 * @summary The options of {@linkcode documentParts}.
 * @public
 */
export interface IPartOptions {
  /** Leaves out a `#` heading at the start of the document, as `renderMarkdown` does. Default: `false`. */
  readonly dropTitle?: boolean;
}

/**
 * @summary The level and the id of a heading.
 * @internal
 */
export interface IHeadingPlace {
  /** The level, 1 to 6. */
  readonly level: number;
  /** The id. */
  readonly id: string;
}
