/**
 * @fileoverview
 * @summary Translation of the site (P-019): the UI messages, the translated doc comments, and the catalogs that `tsdocurator i18n extract` writes.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { isThere, readText } from '../site.io.ts';
import {
  NODE_KIND,
  parseDocComment,
  printInline,
  TAG,
  type IBlockTagNode,
  type IDocComment,
  type TInlineNode,
} from '@tsdocurator/core/doctree';

import { escapeHtml } from '../html/index.ts';
import {
  createFormatContext,
  formatMessage,
  parseMessage,
  textDirection,
  type TCompiledMessage,
} from '../webkrnl-i18n/index.ts';
import { ALIKE, NAMED_BLOCKS, SUMMARY_SUFFIX } from './i18n.const.ts';
import { MessageError } from './i18n.error.ts';
import type {
  ICatalog,
  ICommentPart,
  IContentEntry,
  IContentSource,
  IExtractReport,
  ITranslator,
  ITranslatorOptions,
} from './i18n.types.ts';
import { chainOf, hasContent, isCounted, likeness, resourceKey, sourceHash } from './i18n.utils.ts';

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
    const file = new URL(`../../i18n/${locale}.json`, import.meta.url);
    builtIn.set(
      locale,
      /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(locale) && isThere(file)
        ? (JSON.parse(readText(file)) as Record<string, string>)
        : null,
    );
  }
  return builtIn.get(locale) ?? null;
}

/**
 * @summary Lists the translatable parts of a comment, with the suffixes of their keys.
 *
 * @description
 * The first part is the summary (the body, else the `@summary` block). Then come the
 * `@description`, `@remarks`, `@returns`, `@throws`, `@deprecated`, `@note` and `@default` blocks,
 * and the tags of the project. A second block of the same tag gets `.2`, and so on. The `@param`
 * and `@template` blocks have a part for each name. Examples and `@see` stay as they are, because
 * they are code and references.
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
    parts.push({ suffix: SUMMARY_SUFFIX, nodes: comment.body });
  } else {
    const summary = comment.blocks.find((block) => block.canonicalName === TAG.SUMMARY);
    if (summary !== undefined && hasContent(summary.content)) {
      parts.push({ suffix: SUMMARY_SUFFIX, nodes: summary.content });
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
  const summary = replace.get(SUMMARY_SUFFIX);
  const bodyIsSummary = hasContent(comment.body);
  const counts = new Map<string, number>();
  const blocks = comment.blocks.map((block): IBlockTagNode => {
    if (!hasContent(block.content)) {
      return block;
    }
    let suffix: string | undefined;
    if (block.canonicalName === TAG.SUMMARY && !bodyIsSummary) {
      suffix = SUMMARY_SUFFIX;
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
  const links = source.filter(
    (node) => node.kind === NODE_KIND.INLINE_TAG && node.reference !== undefined,
  );
  const used = new Set<TInlineNode>();
  return comment.body.map((node): TInlineNode => {
    if (node.kind !== NODE_KIND.INLINE_TAG) {
      return node;
    }
    const match =
      links.find(
        (link) =>
          !used.has(link) &&
          link.kind === NODE_KIND.INLINE_TAG &&
          link.reference?.text === node.reference?.text,
      ) ??
      links.find(
        (link) =>
          link.kind === NODE_KIND.INLINE_TAG && link.reference?.text === node.reference?.text,
      );
    if (match === undefined || match.kind !== NODE_KIND.INLINE_TAG) {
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
 * UI messages come from the project catalog, then the catalog of tsdocurator for the locale, its
 * language, the source locale and English. Content comes only from the project catalog. A part with
 * no translation, or with a stale one, shows the source and has a mark. In the source locale, there
 * are no translations and no marks.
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
        throw new MessageError(key, locale, error as Error);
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
 * A new key gets an entry with its source, its hash and an empty translation. A known key keeps its
 * translation. When its source changed, the entry gets the new source and hash and `stale: true`.
 * The site then shows the source until a translator checks it and removes the mark. A key that the
 * site no longer has stays in the catalog, and the report lists it as obsolete, because a rename
 * does not move a translation (A-29). The function removes such an entry when it has no
 * translation. The UI section does not change.
 *
 * The key of a part of a Markdown file has the hash of its text, so a change of the text makes a
 * new key. The function then looks in the same file for the old part that is most like the new one.
 * It moves that translation to the new key, with `stale: true`.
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
