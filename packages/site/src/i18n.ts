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
 * | Content  | `res:<path>#<hash>`                    | inline Markdown         | the same section: the parts of resources and examples (M8.3) |
 *
 * Content entries are comment text, not ICU: comment text is full of `{@link …}` braces,
 * which ICU would make translators escape. A translated part keeps its links: each link
 * tag in the translation takes the target of the link tag of the source part that has the
 * same reference text. A content entry keeps the source text and its hash, so a changed
 * source marks the translation stale. A missing or stale translation falls back to the
 * source text, marked with the source language and a "not translated" note.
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

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

import {
  parseDocComment,
  printInline,
  type IBlockTagNode,
  type IDocComment,
  type TInlineNode,
} from '@tsdocurator/core/doctree';

import { escapeHtml } from './html.ts';
import { isOtherTag } from './render-doc.ts';
import {
  createFormatContext,
  formatMessage,
  parseMessage,
  textDirection,
  type TCompiledMessage,
} from './webkrnl-i18n.ts';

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
  /** `true` when the source changed after the translation; the site shows the source until a translator checks it. */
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
   * Formats a UI message as HTML. The text of the message and the parameters are escaped;
   * the HTML parameters go in as they are.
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
   * Returns the translation of a text part of a Markdown file, by the path of the file and
   * the text of the part, or `undefined` when it has no current translation.
   */
  readonly markdown: (path: string, text: string) => string | undefined;
  /** Tells if inline nodes are a fallback to the source text: the site marks them. */
  readonly untranslated: (nodes: readonly TInlineNode[]) => boolean;
}

/**
 * @summary The UI catalogs that ship with tsdocurator, by locale, read on first use.
 * @type {Map<string, Readonly<Record<string, string>> | null>}
 */
const builtIn = new Map<string, Readonly<Record<string, string>> | null>();

/**
 * @summary Reads the UI catalog of tsdocurator for a locale.
 * @param {string} locale The locale.
 * @returns {Readonly<Record<string, string>> | null} The messages, or `null` when tsdocurator has no catalog for the locale.
 * @public
 */
export function builtInMessages(locale: string): Readonly<Record<string, string>> | null {
  if (!builtIn.has(locale)) {
    const file = new URL(`../i18n/${locale}.json`, import.meta.url);
    builtIn.set(
      locale,
      /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(locale) && existsSync(file)
        ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>)
        : null,
    );
  }
  return builtIn.get(locale) ?? null;
}

/**
 * @summary Returns the locales to look a UI key up in: the locale, its language, then the source and its language.
 * @param {string} locale The locale, for example `fr-CA`.
 * @param {string} source The source locale.
 * @returns {string[]} The chain, with no repeats, ending with `en`.
 */
function chainOf(locale: string, source: string): string[] {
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
 * @summary The block tags whose content is translatable, keyed by count (`#returns`, `#throws.2`).
 * @type {readonly string[]}
 */
const COUNTED_BLOCKS: readonly string[] = [
  'description',
  'remarks',
  'returns',
  'throws',
  'defaultValue',
  'deprecated',
  'note',
];

/**
 * @summary The block tags whose content is translatable, keyed by their parameter name.
 * @type {readonly string[]}
 */
const NAMED_BLOCKS: readonly string[] = ['param', 'template'];

/**
 * @summary Tells if inline nodes have any text other than white space.
 * @param {readonly TInlineNode[]} nodes The nodes.
 * @returns {boolean} `true` when there is content.
 */
function hasContent(nodes: readonly TInlineNode[]): boolean {
  return nodes.some((node) => node.kind !== 'text' || node.text.trim() !== '');
}

/**
 * @summary Tells if the blocks of a tag have keys with a number.
 * @param {string} name The main name of the tag.
 * @returns {boolean} `true` for a tag whose text the pages show.
 */
function isCounted(name: string): boolean {
  return COUNTED_BLOCKS.includes(name) || isOtherTag(name);
}

/**
 * @summary Lists the translatable parts of a comment, with the suffixes of their keys.
 *
 * @description
 * The parts are: the summary (the body, else the `@summary` block), the `@description`,
 * `@remarks`, `@returns`, `@throws`, `@deprecated`, `@note` and `@default` blocks and the tags
 * of the project (a second block of the same tag gets `.2`, and so on), and the `@param` and
 * `@template` blocks by name.
 * Examples and `@see` stay as they are: they are code and references.
 *
 * @example
 * Example 1: The keys of a method comment
 * ```ts
 * commentParts(doc).map((part) => part.suffix); // ['#summary', '#param:item', '#returns']
 * ```
 *
 * @example
 * Example 2: The source text of the summary
 * ```ts
 * printInline(commentParts(doc)[0]!.nodes);
 * ```
 *
 * @param {IDocComment | undefined} comment The comment.
 * @returns {ICommentPart[]} The parts, in order.
 *
 * @public
 */
export function commentParts(comment: IDocComment | undefined): ICommentPart[] {
  if (comment === undefined) {
    return [];
  }
  const parts: ICommentPart[] = [];
  if (hasContent(comment.body)) {
    parts.push({ suffix: '#summary', nodes: comment.body });
  } else {
    const summary = comment.blocks.find((block) => block.canonicalName === 'summary');
    if (summary !== undefined && hasContent(summary.content)) {
      parts.push({ suffix: '#summary', nodes: summary.content });
    }
  }
  const counts = new Map<string, number>();
  for (const block of comment.blocks) {
    if (!hasContent(block.content)) {
      continue;
    }
    if (isCounted(block.canonicalName)) {
      const count = (counts.get(block.canonicalName) ?? 0) + 1;
      counts.set(block.canonicalName, count);
      parts.push({
        suffix: `#${block.canonicalName}${count === 1 ? '' : `.${count}`}`,
        nodes: block.content,
      });
    } else if (NAMED_BLOCKS.includes(block.canonicalName) && block.parameter !== undefined) {
      parts.push({
        suffix: `#${block.canonicalName}:${block.parameter.name}`,
        nodes: block.content,
      });
    }
  }
  return parts;
}

/**
 * @summary Returns a comment with some parts replaced, by key suffix.
 * @param {IDocComment} comment The comment.
 * @param {ReadonlyMap<string, readonly TInlineNode[]>} replace The new nodes of the parts, by suffix.
 * @returns {IDocComment} A new comment. The parts that are not in `replace` are the same objects.
 */
function withParts(
  comment: IDocComment,
  replace: ReadonlyMap<string, readonly TInlineNode[]>,
): IDocComment {
  const summary = replace.get('#summary');
  const bodyIsSummary = hasContent(comment.body);
  const counts = new Map<string, number>();
  const blocks = comment.blocks.map((block): IBlockTagNode => {
    if (!hasContent(block.content)) {
      return block;
    }
    let suffix: string | undefined;
    if (block.canonicalName === 'summary' && !bodyIsSummary) {
      suffix = '#summary';
    } else if (isCounted(block.canonicalName)) {
      const count = (counts.get(block.canonicalName) ?? 0) + 1;
      counts.set(block.canonicalName, count);
      suffix = `#${block.canonicalName}${count === 1 ? '' : `.${count}`}`;
    } else if (NAMED_BLOCKS.includes(block.canonicalName) && block.parameter !== undefined) {
      suffix = `#${block.canonicalName}:${block.parameter.name}`;
    }
    const nodes = suffix === undefined ? undefined : replace.get(suffix);
    return nodes === undefined ? block : { ...block, content: nodes };
  });
  return {
    ...comment,
    body: bodyIsSummary && summary !== undefined ? summary : comment.body,
    blocks,
  };
}

/**
 * @summary Parses translated comment text into inline nodes, and gives each link the place of the matching link of the source.
 *
 * @description
 * The site finds the target of a link by the place of its tag in the source file. A
 * translation is parsed on its own, so its link tags take the place of the source tag with
 * the same reference text. A link with no match in the source gets no place, so it shows
 * as plain text.
 *
 * @param {string} text The translated text.
 * @param {readonly TInlineNode[]} source The nodes of the source part.
 * @returns {TInlineNode[]} The translated nodes.
 */
function parseTranslation(text: string, source: readonly TInlineNode[]): TInlineNode[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const comment = parseDocComment(
    `/**\n${lines.map((line) => ` * ${line}`).join('\n')}\n */`,
  ).comment;
  const links = source.filter((node) => node.kind === 'inlineTag' && node.reference !== undefined);
  const used = new Set<TInlineNode>();
  return comment.body.map((node): TInlineNode => {
    if (node.kind !== 'inlineTag') {
      return node;
    }
    const match =
      links.find(
        (link) =>
          !used.has(link) &&
          link.kind === 'inlineTag' &&
          link.reference?.text === node.reference?.text,
      ) ??
      links.find(
        (link) => link.kind === 'inlineTag' && link.reference?.text === node.reference?.text,
      );
    if (match === undefined || match.kind !== 'inlineTag') {
      return { ...node, range: { start: -1, end: -1 } };
    }
    used.add(match);
    return { ...node, range: match.range };
  });
}

/**
 * @summary Makes the translator of one locale.
 *
 * @description
 * UI messages come from the project catalog, then the catalog of tsdocurator for the locale,
 * its language, the source locale and English. Content comes only from the project catalog:
 * a part with no translation, or a stale one, falls back to the source and is marked. In
 * the source locale nothing is translated and nothing is marked.
 *
 * @example
 * Example 1: A UI message with a plural
 * ```ts
 * createTranslator({ locale: 'fr', source: 'en' }).text('search.results', { count: 2, query: 'q' }); // '2 résultats.'
 * ```
 *
 * @example
 * Example 2: A message with HTML in it
 * ```ts
 * i18n.t('doc.inheritedFrom', {}, { source: '<a href="Queue.html"><code>Queue</code></a>' });
 * ```
 *
 * @param {ITranslatorOptions} options The locale, the source locale and the catalog.
 * @returns {ITranslator} The translator.
 *
 * @throws {Error} When a UI message is not valid ICU.
 *
 * @public
 */
export function createTranslator(options: ITranslatorOptions): ITranslator {
  const { locale, source } = options;
  const chain = chainOf(locale, source);
  const compiledCache = new Map<string, TCompiledMessage>();
  const context = createFormatContext(locale);
  const untranslatedNodes = new WeakSet<readonly TInlineNode[]>();
  const lookup = (key: string): string => {
    const own = options.catalog?.ui?.[key];
    if (own !== undefined && own !== '') {
      return own;
    }
    for (const each of chain) {
      const message = builtInMessages(each)?.[key];
      if (message !== undefined) {
        return message;
      }
    }
    return key;
  };
  const compile = (key: string): TCompiledMessage => {
    let message = compiledCache.get(key);
    if (message === undefined) {
      try {
        message = parseMessage(lookup(key));
      } catch (error) {
        throw new Error(
          `The UI message "${key}" of the locale ${locale} is not valid ICU: ${(error as Error).message}`,
          { cause: error },
        );
      }
      compiledCache.set(key, message);
    }
    return message;
  };
  const text: ITranslator['text'] = (key, params = {}) =>
    formatMessage(compile(key), params, context);
  const t: ITranslator['t'] = (key, params = {}, html = {}) => {
    // HTML parameters go through the formatter as private-use placeholders, so the text
    // around them can be escaped and the HTML put back after.
    const names = Object.keys(html);
    const marks = Object.fromEntries(names.map((name, index) => [name, `${index}`]));
    let out = escapeHtml(formatMessage(compile(key), { ...params, ...marks }, context));
    names.forEach((name, index) => {
      out = out.split(`${index}`).join(html[name] as string);
    });
    return out;
  };
  const docCache = new Map<string, IDocComment>();
  const doc: ITranslator['doc'] = (comment, base) => {
    if (comment === undefined || locale === source) {
      return comment;
    }
    const cached = docCache.get(base);
    if (cached !== undefined) {
      return cached;
    }
    const replace = new Map<string, readonly TInlineNode[]>();
    for (const part of commentParts(comment)) {
      const entry = options.catalog?.content?.[`${base}${part.suffix}`];
      const current = printInline(part.nodes);
      if (
        entry !== undefined &&
        entry.text.trim() !== '' &&
        entry.stale !== true &&
        entry.hash === sourceHash(current)
      ) {
        replace.set(part.suffix, parseTranslation(entry.text, part.nodes));
      } else {
        // A new array, so the mark applies to this fallback and not to the source everywhere.
        const fallback = [...part.nodes];
        untranslatedNodes.add(fallback);
        replace.set(part.suffix, fallback);
      }
    }
    const translated = withParts(comment, replace);
    docCache.set(base, translated);
    return translated;
  };
  return {
    locale,
    source,
    direction: textDirection(locale),
    t,
    text,
    compiled: (keys) => Object.fromEntries(keys.map((key) => [key, compile(key)])),
    doc,
    markdown: (path, source) => {
      const entry = options.catalog?.content?.[resourceKey(path, source)];
      return entry === undefined || entry.stale === true || entry.text.trim() === ''
        ? undefined
        : entry.text;
    },
    untranslated: (nodes) => untranslatedNodes.has(nodes),
  };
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

/**
 * @summary The least likeness of two texts, from 0 to 1, for the second to be a change of the first.
 * @type {number}
 */
const ALIKE = 0.5;

/**
 * @summary Returns the likeness of two sets of words: twice the common words, divided by all words.
 * @param {ReadonlySet<string>} a The words of a text.
 * @param {ReadonlySet<string>} b The words of the other text.
 * @returns {number} From 0, no common word, to 1, the same words.
 */
function likeness(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let common = 0;
  for (const word of a) {
    common += b.has(word) ? 1 : 0;
  }
  return a.size + b.size === 0 ? 0 : (2 * common) / (a.size + b.size);
}

/**
 * @summary Moves the translations of changed parts of Markdown files to the new keys, and marks them stale.
 *
 * @description
 * For each file, the function compares each new part with the translated parts that the file
 * no longer has. The pairs that are most alike come first, and each old part is used once.
 *
 * ```text
 *   res:docs/GUIDE.md#aaa  "Install the package."  --+
 *                                                    +-- alike --> res:docs/GUIDE.md#bbb, stale
 *   res:docs/GUIDE.md#bbb  "Install the packages." --+
 * ```
 *
 * @param {Record<string, IContentEntry>} entries The entries of the catalog. The function changes them.
 * @param {readonly IContentSource[]} sources The parts of the site.
 * @param {ReadonlySet<string>} keys The keys of the parts.
 */
function moveChangedParts(
  entries: Record<string, IContentEntry>,
  sources: readonly IContentSource[],
  keys: ReadonlySet<string>,
): void {
  const words = (text: string): Set<string> =>
    new Set(text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []);
  const fileOf = (key: string): string => key.slice(0, key.lastIndexOf('#'));
  const gone = new Map<string, Array<readonly [key: string, words: Set<string>]>>();
  for (const [key, entry] of Object.entries(entries)) {
    if (key.startsWith('res:') && !keys.has(key) && entry.text.trim() !== '') {
      const list = gone.get(fileOf(key)) ?? [];
      list.push([key, words(entry.source)]);
      gone.set(fileOf(key), list);
    }
  }
  const pairs = sources
    .filter((part) => !Object.hasOwn(entries, part.key) && gone.has(fileOf(part.key)))
    .flatMap((part) => {
      const own = words(part.text);
      return (gone.get(fileOf(part.key)) ?? []).map(
        ([key, old]) => [likeness(old, own), key, part] as const,
      );
    })
    .filter(([like]) => like >= ALIKE)
    .sort((a, b) => b[0] - a[0]);
  for (const [, key, part] of pairs) {
    const old = entries[key];
    if (old !== undefined && !Object.hasOwn(entries, part.key)) {
      entries[part.key] = {
        source: part.text,
        hash: sourceHash(part.text),
        text: old.text,
        stale: true,
      };
      delete entries[key];
    }
  }
}

/**
 * @summary Merges the current content of a site into the catalog of a target locale.
 *
 * @description
 * A new key gets an entry with its source, its hash and an empty translation. A known key
 * keeps its translation; when its source changed, the entry gets the new source and hash
 * and `stale: true`, so the site shows the source until a translator checks it and removes
 * the mark. A key that the site no longer has stays in the catalog, and the report lists
 * it as obsolete (A-29: a rename does not move a translation). An entry with no translation
 * has nothing to keep, so it goes. The UI section is kept as it is.
 *
 * The key of a part of a Markdown file has the hash of its text, so a change of the text
 * makes a new key. The function then looks for the old part of the same file that is most
 * like the new one, and moves its translation to the new key with `stale: true`.
 *
 * @example
 * Example 1: A first extract
 * ```ts
 * extractCatalog(undefined, 'fr', sources).added.length; // every key
 * ```
 *
 * @example
 * Example 2: After a source change
 * ```ts
 * extractCatalog(catalog, 'fr', sources).stale; // ['sym:@fx/lib:Queue#summary']
 * ```
 *
 * @param {ICatalog | undefined} catalog The catalog so far, or `undefined` for a new one.
 * @param {string} locale The target locale.
 * @param {readonly IContentSource[]} sources The parts of the site.
 * @returns {IExtractReport} The new catalog and what changed.
 *
 * @public
 */
export function extractCatalog(
  catalog: ICatalog | undefined,
  locale: string,
  sources: readonly IContentSource[],
): IExtractReport {
  const before = { ...catalog?.content };
  const keys = new Set(sources.map((part) => part.key));
  moveChangedParts(before, sources, keys);
  const content: Record<string, IContentEntry> = {};
  const added: string[] = [];
  const stale: string[] = [];
  let translated = 0;
  for (const part of sources) {
    const hash = sourceHash(part.text);
    const known = Object.hasOwn(before, part.key) ? before[part.key] : undefined;
    if (known === undefined) {
      content[part.key] = { source: part.text, hash, text: '' };
      added.push(part.key);
    } else if (known.hash !== hash) {
      content[part.key] = {
        source: part.text,
        hash,
        text: known.text,
        ...(known.text === '' ? {} : { stale: true }),
      };
      if (known.text !== '') {
        stale.push(part.key);
      }
    } else {
      content[part.key] = known;
      if (known.text !== '' && known.stale !== true) {
        translated += 1;
      } else if (known.stale === true) {
        stale.push(part.key);
      }
    }
  }
  const obsolete = Object.keys(before).filter(
    (key) => !keys.has(key) && before[key]?.text.trim() !== '',
  );
  for (const key of obsolete) {
    content[key] = before[key] as IContentEntry;
  }
  return {
    catalog: { locale, ...(catalog?.ui === undefined ? {} : { ui: catalog.ui }), content },
    added,
    stale,
    obsolete,
    translated,
  };
}
