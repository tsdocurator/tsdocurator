/**
 * @fileoverview
 * @summary Tests of milestone M7: the UI catalogs, the translator, the content catalogs and `i18n extract`.
 * @author MathAid
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseDocComment, printInline } from '@tsdocurator/core/doctree';
import type { IDocComment, TInlineNode } from '@tsdocurator/core/doctree';
import { describe, expect, it } from 'vitest';

import {
  builtInMessages,
  commentParts,
  createTranslator,
  extractCatalog,
  resourceKey,
  sourceHash,
  type ICatalog,
  type IContentEntry,
  type IContentSource,
} from '../src/i18n/index.ts';
import { inlineHtml } from '../src/render-doc/index.ts';
import { parseMessage } from '../src/webkrnl-i18n/index.ts';

/**
 * @summary One part of a compiled ICU message, as far as the tests read it.
 */
interface IMessagePart {
  /** The name of the argument, for an argument, a plural or a select. */
  readonly name?: string;
  /** The cases of a plural or a select. */
  readonly options?: Readonly<Record<string, unknown>>;
}

/**
 * @summary The folder of the UI catalogs of tsdocurator.
 * @type {string}
 */
const CATALOGS = join(dirname(fileURLToPath(import.meta.url)), '..', 'i18n');

/**
 * @summary Reads a UI catalog of tsdocurator.
 * @param {string} locale The locale.
 * @returns {Record<string, string>} The messages.
 */
function uiCatalog(locale: string): Record<string, string> {
  return JSON.parse(readFileSync(join(CATALOGS, `${locale}.json`), 'utf8')) as Record<
    string,
    string
  >;
}

/**
 * @summary Parses a doc comment and returns its tree.
 * @param {string} source The comment, with `/**` and `*\/`.
 * @returns {IDocComment} The comment tree.
 */
function doc(source: string): IDocComment {
  return parseDocComment(source).comment;
}

/**
 * @summary The names of the arguments of an ICU message, such as `count` and `query`.
 * @param {string} message The message.
 * @returns {string[]} The names, sorted, each once.
 */
function argumentsOf(message: string): string[] {
  const names = new Set<string>();
  const walk = (nodes: unknown): void => {
    for (const node of nodes as unknown[]) {
      if (typeof node !== 'object' || node === null) {
        continue;
      }
      const part = node as IMessagePart;
      if (part.name !== undefined) {
        names.add(part.name);
      }
      for (const option of Object.values(part.options ?? {})) {
        walk(option);
      }
    }
  };
  walk(parseMessage(message));
  return [...names].sort();
}

describe('the UI catalogs of tsdocurator', () => {
  const english = uiCatalog('en');
  const locales = readdirSync(CATALOGS)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -5));

  it('include English, French and Arabic', () => {
    expect(locales).toEqual(expect.arrayContaining(['en', 'fr', 'ar']));
  });

  it.each(locales)('%s has every key of English and no other key', (locale) => {
    expect(Object.keys(uiCatalog(locale)).sort()).toEqual(Object.keys(english).sort());
  });

  it.each(locales)('%s has only valid ICU messages, with the arguments of English', (locale) => {
    const catalog = uiCatalog(locale);
    for (const [key, message] of Object.entries(catalog)) {
      expect(() => parseMessage(message), `${locale} ${key}`).not.toThrow();
      expect(argumentsOf(message), `${locale} ${key}`).toEqual(argumentsOf(english[key] ?? ''));
    }
  });

  it('reads a region locale from its language, and returns null for an unknown one', () => {
    expect(builtInMessages('fr')?.['nav.tree']).toBe('Arbre');
    expect(builtInMessages('xx')).toBeNull();
  });
});

describe('createTranslator', () => {
  const fr = createTranslator({ locale: 'fr', source: 'en' });
  const ar = createTranslator({ locale: 'ar', source: 'en' });

  it('formats plurals with the rules of the locale', () => {
    expect(fr.text('search.results', { count: 0, query: 'q' })).toBe('Aucun résultat pour « q ».');
    expect(fr.text('search.results', { count: 2, query: 'q' })).toBe('2 résultats.');
    expect(ar.text('search.results', { count: 2, query: 'q' })).toBe('نتيجتان.');
    expect(ar.text('search.results', { count: 3, query: 'q' })).toMatch(/نتائج/);
  });

  it('tells the direction of the text', () => {
    expect(fr.direction).toBe('ltr');
    expect(ar.direction).toBe('rtl');
  });

  it('escapes the text and the parameters, and keeps the HTML parameters', () => {
    const html = fr.t('uses.link', { count: 1 }, { name: '<code>Queue</code>' });
    expect(html).toBe('1 symbole utilise <code>Queue</code>.');
    expect(fr.t('doc.since', { version: '<b>' })).toBe('depuis &lt;b&gt;');
  });

  it('uses the UI section of the project catalog first, then tsdocurator, then English', () => {
    const catalog: ICatalog = { locale: 'fr', ui: { 'nav.tree': 'Arborescence' } };
    const own = createTranslator({ locale: 'fr-CA', source: 'en', catalog });
    expect(own.text('nav.tree')).toBe('Arborescence');
    expect(own.text('kind.class')).toBe('classe');
    expect(createTranslator({ locale: 'sw', source: 'en' }).text('nav.tree')).toBe('Tree');
  });

  it('rejects a project message that is not valid ICU, with its key', () => {
    const catalog: ICatalog = { locale: 'fr', ui: { 'nav.tree': '{count, plural,' } };
    expect(() =>
      createTranslator({ locale: 'fr', source: 'en', catalog }).text('nav.tree'),
    ).toThrow(/nav\.tree/);
  });
});

describe('content translation', () => {
  const comment = doc(`/**
 * @summary A queue. See {@link Stack} and {@link Deque}.
 * @description
 * The queue keeps the order.
 * @param item The item to add.
 * @returns The size.
 */`);
  const parts = commentParts(comment);
  const keyed = Object.fromEntries(parts.map((part) => [part.suffix, printInline(part.nodes)]));

  it('splits a comment into parts with stable keys', () => {
    expect(Object.keys(keyed)).toEqual(
      expect.arrayContaining(['#summary', '#description', '#param:item', '#returns']),
    );
    expect(keyed['#summary']).toBe('A queue. See {@link Stack} and {@link Deque}.');
  });

  /**
   * @summary Makes a French catalog with one translated part.
   * @param {string} suffix The suffix of the part.
   * @param {string} text The translation.
   * @param {boolean} [stale] Marks the entry stale.
   * @returns {ICatalog} The catalog.
   */
  const catalogWith = (suffix: string, text: string, stale = false): ICatalog => {
    const source = keyed[suffix] as string;
    return {
      locale: 'fr',
      content: {
        [`sym:x${suffix}`]: { source, hash: sourceHash(source), text, ...(stale ? { stale } : {}) },
      },
    };
  };

  it('uses a current translation and gives its links the ranges of the source links', () => {
    const fr = createTranslator({
      locale: 'fr',
      source: 'en',
      catalog: catalogWith('#summary', 'Voir {@link Deque} et {@link Stack}. Une file.'),
    });
    const translated = commentParts(fr.doc(comment, 'sym:x'));
    const summary = translated.find((part) => part.suffix === '#summary');
    expect(printInline(summary?.nodes ?? [])).toBe(
      'Voir {@link Deque} et {@link Stack}. Une file.',
    );
    const sourceLinks = parts
      .find((part) => part.suffix === '#summary')
      ?.nodes.filter((node) => node.kind === 'inlineTag');
    const links = summary?.nodes.filter((node) => node.kind === 'inlineTag') ?? [];
    expect(links[0]?.range).toEqual(sourceLinks?.[1]?.range);
    expect(links[1]?.range).toEqual(sourceLinks?.[0]?.range);
    expect(fr.untranslated(summary?.nodes ?? [])).toBe(false);
  });

  it('falls back to the source, with a mark, for a missing, stale or outdated translation', () => {
    const missing = createTranslator({ locale: 'fr', source: 'en' });
    const stale = createTranslator({
      locale: 'fr',
      source: 'en',
      catalog: catalogWith('#returns', 'La taille.', true),
    });
    const outdated: ICatalog = {
      locale: 'fr',
      content: {
        'sym:x#returns': { source: 'Old.', hash: sourceHash('Old.'), text: 'La taille.' },
      },
    };
    for (const translator of [
      missing,
      stale,
      createTranslator({ locale: 'fr', source: 'en', catalog: outdated }),
    ]) {
      const part = commentParts(translator.doc(comment, 'sym:x')).find(
        (each) => each.suffix === '#returns',
      );
      expect(printInline(part?.nodes ?? [])).toBe('The size.');
      expect(translator.untranslated(part?.nodes ?? [])).toBe(true);
    }
  });

  it('marks a fallback paragraph with the source language and the note', () => {
    const fr = createTranslator({ locale: 'fr', source: 'en' });
    const part = commentParts(fr.doc(comment, 'sym:x')).find((each) => each.suffix === '#returns');
    const html = inlineHtml(
      part?.nodes as readonly TInlineNode[],
      {
        resolve: () => undefined,
        untranslated: fr.untranslated,
        sourceLocale: 'en',
        untranslatedNote: fr.text('notice.untranslated'),
      } as unknown as Parameters<typeof inlineHtml>[1],
    );
    expect(html).toMatch(/^<p lang="en" dir="ltr" data-untranslated="[^"]+">The size\.<\/p>$/);
  });

  it('translates nothing and marks nothing in the source locale', () => {
    const en = createTranslator({ locale: 'en', source: 'en' });
    expect(en.doc(comment, 'sym:x')).toBe(comment);
  });
});

describe('extractCatalog', () => {
  const sources = [
    { key: 'sym:a#summary', text: 'A.' },
    { key: 'sym:b#summary', text: 'B.' },
  ];

  it('adds every part of a new catalog, with an empty translation', () => {
    const report = extractCatalog(undefined, 'fr', sources);
    expect(report.added).toEqual(['sym:a#summary', 'sym:b#summary']);
    expect(report.catalog.content?.['sym:a#summary']).toEqual({
      source: 'A.',
      hash: sourceHash('A.'),
      text: '',
    });
    expect(report.translated).toBe(0);
  });

  it('marks a changed source stale, keeps a removed key as obsolete, and keeps the UI section', () => {
    const before: ICatalog = {
      locale: 'fr',
      ui: { 'nav.tree': 'Arborescence' },
      content: {
        'sym:a#summary': { source: 'Old A.', hash: sourceHash('Old A.'), text: 'Ancien A.' },
        'sym:b#summary': { source: 'B.', hash: sourceHash('B.'), text: 'B fr.' },
        'sym:gone#summary': { source: 'G.', hash: sourceHash('G.'), text: 'G fr.' },
      },
    };
    const report = extractCatalog(before, 'fr', sources);
    expect(report.stale).toEqual(['sym:a#summary']);
    expect(report.catalog.content?.['sym:a#summary']).toMatchObject({
      source: 'A.',
      text: 'Ancien A.',
      stale: true,
    });
    expect(report.obsolete).toEqual(['sym:gone#summary']);
    expect(report.catalog.content?.['sym:gone#summary']?.text).toBe('G fr.');
    expect(report.translated).toBe(1);
    expect(report.catalog.ui).toEqual({ 'nav.tree': 'Arborescence' });
  });

  it('moves the translation of a changed part of a Markdown file to its new key, as stale', () => {
    const part = (path: string, text: string): IContentSource => ({
      key: resourceKey(path, text),
      text,
    });
    const entry = (source: string, text: string): readonly [string, IContentEntry] => [
      resourceKey('docs/A.md', source),
      { source, hash: sourceHash(source), text },
    ];
    const before: ICatalog = {
      locale: 'fr',
      content: Object.fromEntries([
        entry('Install the package now.', 'Installez le paquet maintenant.'),
        entry('Use the queue.', 'Utilisez la file.'),
        entry('A removed line.', 'Une ligne retirée.'),
        entry('Never translated.', ''),
      ]),
    };
    const now = [
      part('docs/A.md', 'Install the packages now.'),
      part('docs/A.md', 'Use the queue.'),
      part('docs/A.md', 'Something else entirely.'),
      // The same change in another file has nothing to do with this one.
      part('docs/B.md', 'Install the packages now.'),
    ];
    const report = extractCatalog(before, 'fr', now);
    expect(report.catalog.content?.[now[0]?.key as string]).toEqual({
      source: 'Install the packages now.',
      hash: sourceHash('Install the packages now.'),
      text: 'Installez le paquet maintenant.',
      stale: true,
    });
    expect(report.stale).toEqual([now[0]?.key]);
    expect(report.added).toEqual([now[2]?.key, now[3]?.key]);
    expect(report.translated).toBe(1);
    // The entry with no translation is gone; the other one stays until a person removes it.
    expect(report.obsolete).toEqual([resourceKey('docs/A.md', 'A removed line.')]);
    expect(Object.keys(report.catalog.content ?? {})).toHaveLength(5);
    // A second run changes nothing.
    expect(extractCatalog(report.catalog, 'fr', now).catalog).toEqual(report.catalog);
  });
});

describe('the translations of Markdown files', () => {
  it('uses a current translation only', () => {
    const entry = (source: string, more: object): readonly [string, IContentEntry] => [
      resourceKey('README.md', source),
      { source, hash: sourceHash(source), text: 'Texte', ...more },
    ];
    const i18n = createTranslator({
      locale: 'fr',
      source: 'en',
      catalog: {
        locale: 'fr',
        content: Object.fromEntries([
          entry('Current', {}),
          entry('Stale', { stale: true }),
          entry('Empty', { text: ' ' }),
        ]),
      },
    });
    expect(i18n.markdown('README.md', 'Current')).toBe('Texte');
    expect(i18n.markdown('README.md', 'Stale')).toBeUndefined();
    expect(i18n.markdown('README.md', 'Empty')).toBeUndefined();
    expect(i18n.markdown('docs/README.md', 'Current')).toBeUndefined();
  });
});

describe('the message keys', () => {
  it('that the generator uses are all in the English catalog', () => {
    // A key that is not there shows as the key itself, as `notice.untranslated` did in M8.1.
    const folder = new URL('../src/', import.meta.url);
    const english = new Set(Object.keys(builtInMessages('en') ?? {}));
    const missing: string[] = [];
    let count = 0;
    const files = readdirSync(folder, { recursive: true, encoding: 'utf8' });
    for (const name of files.filter((file) => file.endsWith('.ts'))) {
      const code = readFileSync(new URL(name, folder), 'utf8').replace(/^\s*(\*|\/\/).*$/gm, '');
      for (const [, key = ''] of code.matchAll(/\b(?:t|text)\(\s*'([a-z]\w*(?:\.\w+)+)'/g)) {
        count += 1;
        if (!english.has(key)) {
          missing.push(`${name}: ${key}`);
        }
      }
    }
    expect(count).toBeGreaterThan(100);
    expect(missing).toEqual([]);
    // The playground has its keys in the script, also as the values of a table.
    const script = readFileSync(new URL('../assets/js/playground.js', import.meta.url), 'utf8');
    const used = new Set([...script.matchAll(/'(playground\.\w+)'/g)].map((match) => match[1]));
    expect([...used].sort()).toEqual(
      [...english].filter((key) => key.startsWith('playground.')).sort(),
    );
  });
});
