/**
 * @fileoverview
 * @summary The types of the messages and the translations.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IDocComment, TInlineNode } from '@tsdocurator/core/doctree';

import type { TCompiledMessage } from '../webkrnl-i18n/index.ts';

/**
 * @summary One translated content entry of a catalog.
 * @public
 */
export interface IContentEntry {
  /** The source text of the part, as `i18n extract` saw it. */
  readonly source: string;
  /** The hash of the source text. A different hash of the current source makes the entry stale. */
  readonly hash: string;
  /** The translation, as doc-comment text. Empty when nobody translated it yet. */
  readonly text: string;
  /**
   * `true` when the source changed after the translation. The site then shows the source until a
   * translator checks it.
   */
  readonly stale?: boolean;
}

/**
 * @summary The catalog of one target locale: UI messages that replace the built-in ones, and the translated content.
 * @public
 */
export interface ICatalog {
  /** The locale of the catalog, for example `fr`. */
  readonly locale: string;
  /** UI messages in ICU MessageFormat, by key. They win over the built-in catalog of tsdocurator. */
  readonly ui?: Readonly<Record<string, string>>;
  /** Translated content, by key, such as `sym:@fx/lib:Queue#summary`. */
  readonly content?: Readonly<Record<string, IContentEntry>>;
}

/**
 * @summary The options of {@linkcode createTranslator}.
 * @public
 */
export interface ITranslatorOptions {
  /** The locale of the pages. */
  readonly locale: string;
  /** The source locale: the language of the code and the comments. */
  readonly source: string;
  /** The catalog of the project for this locale, when there is one. */
  readonly catalog?: ICatalog;
}

/**
 * @summary The translations of one locale.
 * @public
 */
export interface ITranslator {
  /** The locale of the pages. */
  readonly locale: string;
  /** The source locale. */
  readonly source: string;
  /** The direction of the text of the locale. */
  readonly direction: 'ltr' | 'rtl';
  /**
   * Formats a UI message as HTML. The function escapes the text of the message and the parameters.
   * The HTML parameters go in as they are.
   */
  readonly t: (
    key: string,
    params?: Readonly<Record<string, string | number>>,
    html?: Readonly<Record<string, string>>,
  ) => string;
  /** Formats a UI message as plain text, for a value that the caller escapes. */
  readonly text: (key: string, params?: Readonly<Record<string, string | number>>) => string;
  /** Returns the compiled UI messages of some keys, for the scripts of the page. */
  readonly compiled: (keys: readonly string[]) => Record<string, TCompiledMessage>;
  /** Returns a comment with its parts translated, by the base of its keys, such as `sym:@fx/lib:Queue`. */
  readonly doc: (comment: IDocComment | undefined, base: string) => IDocComment | undefined;
  /**
   * Returns the translation of a text part of a Markdown file, or `undefined` when it has no
   * current one. The parameters are the path of the file and the text of the part.
   */
  readonly markdown: (path: string, text: string) => string | undefined;
  /** Tells if inline nodes are a fallback to the source text: the site marks them. */
  readonly untranslated: (nodes: readonly TInlineNode[]) => boolean;
}

/**
 * @summary One translatable part of a comment: its key suffix, and its inline nodes.
 * @public
 */
export interface ICommentPart {
  /** The suffix of the key, such as `#summary`, `#param:item` or `#description.2`. */
  readonly suffix: string;
  /** The inline nodes of the part. */
  readonly nodes: readonly TInlineNode[];
}

/**
 * @summary One part that `i18n extract` found: its key and its source text.
 * @public
 */
export interface IContentSource {
  /** The key, such as `sym:@fx/lib:Queue#summary`. */
  readonly key: string;
  /** The source text, as doc-comment text. */
  readonly text: string;
}

/**
 * @summary What `i18n extract` changed in a catalog.
 * @public
 */
export interface IExtractReport {
  /** The new catalog. */
  readonly catalog: ICatalog;
  /** The keys that are new and have no translation yet. */
  readonly added: readonly string[];
  /** The keys whose source changed since the translation. */
  readonly stale: readonly string[];
  /** The keys with a translation that the site no longer has, for example after a rename (A-29). They stay in the catalog. */
  readonly obsolete: readonly string[];
  /** The number of entries with a current translation. */
  readonly translated: number;
}
