/**
 * @fileoverview
 * @summary The types of the text of a resource in each language.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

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
 * @summary A title in plain text.
 * @internal
 */
export interface ITitleText {
  /** The text. */
  readonly text: string;
  /** The language of the text, when it is not the language of the page. */
  readonly lang?: string;
}
