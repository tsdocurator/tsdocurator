/**
 * @fileoverview
 * @summary Splits a Markdown document into its text parts, and puts the translations of the parts in place (milestone M8.3).
 * @description
 * A text part is the inline text of one block: a heading, a paragraph, an item of a list or
 * a cell of a table. The structure of the document always comes from the source, so a
 * translation cannot break it, and a change to one item of a list touches one part only.
 *
 * ```text
 *   ## Install            --> "Install"                      part
 *   Run `pnpm i`,         --> "Run `pnpm i`, then build."    part, one line
 *   then build.
 *   | `a` | Yes |         --> "Yes"                          part. A cell with only code is none
 *   ```ts ... ```         -->                                never a part
 *   <p align="center">    -->                                never a part
 * ```
 *
 * A translation is text from outside the repository (R-21). Its HTML is text too, except
 * formatting elements with no attributes, such as `<kbd>`, which cannot run a script.
 *
 * @example
 * List the parts of a document
 * ```ts
 * documentParts('# Start\n\nRun `pnpm i`.\n'); // ['Start', 'Run `pnpm i`.']
 * ```
 * @author MathAid
 */

import { createHash } from 'node:crypto';

import Token from 'markdown-it/lib/token.mjs';

import { escape } from './escape.ts';
import { markdownIt, plainText, type IRenderEnv } from './markdown.ts';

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
 * @summary What the renderer needs to know about a heading, kept on its opening token.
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
 * @summary A formatting element with no attributes: the slash of a closing tag, and the name.
 * @type {RegExp}
 */
const PLAIN_TAG =
  /^<(\/?)(b|br|code|del|em|i|ins|kbd|mark|q|s|samp|small|strong|sub|sup|u|var|wbr)\s*\/?>$/i;

/**
 * @summary Writes the text of a block on one line, so a new line wrap in the source does not change a part.
 *
 * @description
 * A line break inside a paragraph is white space, so it becomes one space. A hard line break
 * (two spaces or a backslash at the end of a line) becomes a backslash and a new line.
 *
 * @example
 * Example 1: A paragraph with a line wrap
 * ```ts
 * partText('One\n  two'); // 'One two'
 * ```
 *
 * @example
 * Example 2: A hard line break
 * ```ts
 * partText('One  \ntwo'); // 'One\\\ntwo'
 * ```
 *
 * @param {string} content The inline Markdown of a block.
 * @returns {string} The text of the part.
 *
 * @public
 */
export function partText(content: string): string {
  return content
    .replace(/(?: {2,}|\\)\n[ \t]*/g, '\uE001')
    .replace(/[ \t]*\n[ \t]*/g, ' ')
    .replace(/\uE001/g, '\\\n')
    .trim();
}

/**
 * @summary The words that are the same in every language: package names, paths, addresses, versions and numbers.
 * @type {RegExp}
 */
const NAMES = /\S*[/@]\S*|\bv?\d[\w.+-]*/g;

/**
 * @summary Tells if inline tokens have text to translate: a word that is not in code.
 * @param {readonly Token[]} tokens The children of an inline token.
 * @returns {boolean} `false` for code, package names, versions, numbers, signs and HTML alone.
 */
function hasText(tokens: readonly Token[]): boolean {
  return tokens.some((token) => {
    if (token.type === 'text') {
      return /\p{L}/u.test(token.content.replace(NAMES, ''));
    }
    if (token.type === 'image') {
      return hasText(token.children ?? []);
    }
    const label = token.type === 'tdc_reference' ? (token.meta as ILabelMeta).label : undefined;
    return label !== undefined && /\p{L}/u.test(label);
  });
}

/**
 * @summary Tells if inline tokens show no text: only images, whose alternative text is a part.
 * @param {readonly Token[]} tokens The children of an inline token.
 * @returns {boolean} `true` for a logo or a row of badges.
 */
function isImage(tokens: readonly Token[]): boolean {
  return !tokens.some((token) => token.type !== 'image' && hasText([token]));
}

/**
 * @summary The label of a `{@link}` token.
 */
interface ILabelMeta {
  /** The text of the link, when the tag has one. */
  readonly label?: string;
}

/**
 * @summary Makes an empty state for a parse whose render does not matter.
 * @returns {IRenderEnv} The state.
 */
function emptyEnv(): IRenderEnv {
  return { options: {}, ids: new Map(), headings: [], unresolved: [] };
}

/**
 * @summary Lists the text parts of a Markdown document, each one time, in order.
 *
 * @description
 * `tsdocurator i18n extract` writes one catalog entry for each part. A block with no word
 * outside code is not a part, for example a package name or a version. A code block and a
 * block of HTML are not parts either.
 *
 * @example
 * Example 1: A list and a table
 * ```ts
 * documentParts('- One\n- Two\n\n| Key | `a` |\n| --- | --- |\n| 1 | `b` |'); // ['One', 'Two', 'Key']
 * ```
 *
 * @example
 * Example 2: A page that shows the title itself
 * ```ts
 * documentParts('# Start\n\nText.', { dropTitle: true }); // ['Text.']
 * ```
 *
 * @param {string} source The Markdown, without front matter.
 * @param {IPartOptions} [options] Leaves out the title.
 * @returns {string[]} The parts, as inline Markdown.
 *
 * @public
 */
export function documentParts(source: string, options: IPartOptions = {}): string[] {
  const tokens = markdownIt(true).parse(source, emptyEnv());
  const skip = options.dropTitle === true && isTitle(tokens) ? 3 : 0;
  const parts = tokens
    .slice(skip)
    .filter((token) => token.type === 'inline' && hasText(token.children ?? []))
    .map((token) => partText(token.content));
  return [...new Set(parts)];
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
 * @summary Tells if a document starts with a `#` heading.
 * @param {readonly Token[]} tokens The tokens of the document.
 * @returns {boolean} `true` when it does.
 * @internal
 */
export function isTitle(tokens: readonly Token[]): boolean {
  return tokens[0]?.type === 'heading_open' && tokens[0].tag === 'h1';
}

/**
 * @summary Returns the first `#` heading of a document as inline Markdown.
 * @param {string} source The Markdown, without front matter.
 * @returns {string | undefined} The text part of the heading, or `undefined` when there is none.
 * @public
 */
export function documentHeading(source: string): string | undefined {
  const tokens = markdownIt(true).parse(source, emptyEnv());
  const first = tokens.findIndex((token) => token.type === 'heading_open' && token.tag === 'h1');
  const content = first < 0 ? undefined : tokens[first + 1]?.content;
  return content === undefined ? undefined : partText(content);
}

/**
 * @summary Returns the text of inline Markdown, without its marks.
 *
 * @example
 * Example 1: A title with code
 * ```ts
 * inlineText('The `Queue` class'); // 'The Queue class'
 * ```
 *
 * @example
 * Example 2: A title with emphasis
 * ```ts
 * inlineText('*Start* here'); // 'Start here'
 * ```
 *
 * @param {string} markdown The inline Markdown.
 * @returns {string} The text.
 *
 * @public
 */
export function inlineText(markdown: string): string {
  return plainText(markdownIt(true).parseInline(markdown, emptyEnv())[0]?.children ?? []);
}

/**
 * @summary Tells if inline Markdown has text to translate: a word that is not in code.
 * @param {string} markdown The inline Markdown, such as the title of an example.
 * @returns {boolean} `false` for code alone, such as a package name in backticks.
 * @public
 */
export function hasPart(markdown: string): boolean {
  return hasText(markdownIt(true).parseInline(markdown, emptyEnv())[0]?.children ?? []);
}

/**
 * @summary Returns the hash of a document for the `sourceHash` of its whole-file translations.
 *
 * @description
 * The hash is the first 12 hex digits of the SHA-256 of the title and the body. The other
 * values of the front matter are not text, so they do not count.
 *
 * @example
 * Example 1: The value for the front matter of a translation
 * ```ts
 * documentHash(resource.title, resource.body); // '3f2a9c01d4e7'
 * ```
 *
 * @example
 * Example 2: White space at the end does not count
 * ```ts
 * documentHash('Start', 'Text.\n') === documentHash('Start', 'Text.'); // true
 * ```
 *
 * @param {string} title The title of the source.
 * @param {string} body The body of the source.
 * @returns {string} The hash.
 *
 * @public
 */
export function documentHash(title: string, body: string): string {
  return createHash('sha256').update(`${title}\n\n${body.trim()}`).digest('hex').slice(0, 12);
}

/**
 * @summary Parses a translation as inline Markdown. HTML other than closed, plain formatting elements becomes text.
 * @param {string} text The translation.
 * @param {IRenderEnv} env The state of the render, with the link definitions of the source.
 * @returns {Token[]} The tokens.
 */
function translatedTokens(text: string, env: IRenderEnv): Token[] {
  const tokens = markdownIt(true).parseInline(text, env)[0]?.children ?? [];
  const open: string[] = [];
  let closed = true;
  for (const token of tokens) {
    if (token.type !== 'html_inline') {
      continue;
    }
    const [, slash, name = ''] = PLAIN_TAG.exec(token.content) ?? [];
    if (name === '') {
      token.type = 'text';
    } else if (/^w?br$/i.test(name)) {
      closed &&= slash === '';
    } else if (slash === '') {
      open.push(name.toLowerCase());
    } else {
      closed &&= open.pop() === name.toLowerCase();
    }
  }
  if (!closed || open.length > 0) {
    // An element that stays open would change the look of the text after this part.
    for (const token of tokens) {
      token.type = token.type === 'html_inline' ? 'text' : token.type;
    }
  }
  return tokens;
}

/**
 * @summary Puts the translations of a document in place, and marks the parts that have none.
 *
 * @description
 * When no part has a translation, the function marks nothing: the page marks the whole
 * document. Otherwise a block at the top level whose parts all have no translation gets the
 * attributes and the note. In a block with both kinds, such as a list, each part with no
 * translation gets them. An image needs no note, because its text is not visible.
 *
 * @example
 * Example 1: Translate the tokens before the render
 * ```ts
 * const { translated } = translateTokens(tokens, env, translation);
 * ```
 *
 * @example
 * Example 2: A document with no translation
 * ```ts
 * translateTokens(tokens, env, { of: () => undefined, attributes: {}, note: '' }).translated; // 0
 * ```
 *
 * @param {Token[]} tokens The tokens of the document. The function changes them.
 * @param {IRenderEnv} env The state of the render.
 * @param {IMarkdownTranslation} translation The translations and the marks.
 * @returns {IMarkdownPartCount} The numbers of parts.
 *
 * @internal
 */
export function translateTokens(
  tokens: Token[],
  env: IRenderEnv,
  translation: IMarkdownTranslation,
): IMarkdownPartCount {
  /** The parts of each block at the top level: the position of its first token, and its parts with no translation. */
  const blocks: Array<{
    /** The position of the opening token. */
    readonly start: number;
    /** The number of parts. */
    count: number;
    /** The parts with no translation. */
    readonly missing: Token[];
  }> = [];
  let translated = 0;
  let untranslated = 0;
  tokens.forEach((token, index) => {
    if (token.level === 0 && token.nesting >= 0) {
      blocks.push({ start: index, count: 0, missing: [] });
    }
    const children = token.children ?? [];
    const block = blocks.at(-1);
    if (token.type !== 'inline' || block === undefined || !hasText(children)) {
      return;
    }
    block.count += 1;
    const text = translation.of(partText(token.content));
    if (text === undefined) {
      untranslated += 1;
      block.missing.push(token);
      return;
    }
    translated += 1;
    const open = tokens[index - 1];
    if (open?.type === 'heading_open') {
      open.meta = { source: plainText(children) } satisfies IHeadingMeta;
    }
    token.children = translatedTokens(text, env);
  });
  if (translated === 0) {
    return { translated, untranslated };
  }
  const attributes = Object.entries(translation.attributes);
  for (const { start, count, missing } of blocks) {
    const open = tokens[start];
    if (missing.length === 0 || open === undefined) {
      continue;
    }
    if (missing.length === count) {
      const heading = open.type === 'heading_open';
      for (const [name, value] of attributes) {
        open.attrSet(name, value);
      }
      if (missing.some((token) => !isImage(token.children ?? []))) {
        open.attrSet(heading ? 'data-untranslated-heading' : 'data-untranslated', translation.note);
      }
      if (heading) {
        open.meta = { untranslated: true } satisfies IHeadingMeta;
      }
      continue;
    }
    const marks = [...attributes, ['data-untranslated', translation.note]]
      .map(([name, value]) => ` ${name}="${escape(value ?? '')}"`)
      .join('');
    for (const token of missing.filter((each) => !isImage(each.children ?? []))) {
      const before = new Token('html_inline', '', 0);
      const after = new Token('html_inline', '', 0);
      before.content = `<span${marks}>`;
      after.content = '</span>';
      token.children = [before, ...(token.children ?? []), after];
    }
  }
  return { translated, untranslated };
}

/**
 * @summary Gives the headings of a whole-file translation the ids of the headings of its source.
 *
 * @description
 * A link to `GUIDE.md#install` must work in every language. When the translation has the same
 * headings, by number and level, each heading takes the id of the source, and the renderer
 * adds the id of the translated text beside it. When the headings differ, the translation
 * keeps its own ids.
 *
 * @example
 * Example 1: Before the render of a translation
 * ```ts
 * alignHeadings(tokens, sourceHeadings);
 * ```
 *
 * @example
 * Example 2: A translation with one section fewer
 * ```ts
 * alignHeadings(tokens, sourceHeadings); // false
 * ```
 *
 * @param {readonly Token[]} tokens The tokens of the translation. The function changes its headings.
 * @param {ReadonlyArray<{ level: number; id: string }>} source The headings of the source.
 * @returns {boolean} `true` when the headings have the ids of the source.
 *
 * @internal
 */
export function alignHeadings(
  tokens: readonly Token[],
  source: ReadonlyArray<IHeadingPlace>,
): boolean {
  const headings = tokens.filter((token) => token.type === 'heading_open');
  if (
    headings.length !== source.length ||
    headings.some((token, index) => Number(token.tag.slice(1)) !== source[index]?.level)
  ) {
    return false;
  }
  headings.forEach((token, index) => {
    token.meta = { id: (source[index] as IHeadingPlace).id } satisfies IHeadingMeta;
  });
  return true;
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
