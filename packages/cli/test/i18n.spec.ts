/**
 * @fileoverview
 * @summary End-to-end tests: `i18n extract`, a build in English, French and Arabic, and a pseudo-locale that finds hard-coded UI text.
 * @author MathAid
 */

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { IDocModel } from '@tsdocurator/core/model';
import { generateSite, type ICatalog } from '@tsdocurator/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createModel, run } from '../src/index.ts';
import {
  PACKAGE_DIR,
  TYPESCRIPT_FROM,
  capture,
  installedPnpmFixture,
  siteProblems,
  type IInstalledFixture,
} from './helpers.ts';

/**
 * @summary The installed copy of the pnpm fixture, with a config for three locales.
 * @type {IInstalledFixture}
 */
let fixture: IInstalledFixture;

/**
 * @summary The linked model of the fixture.
 * @type {IDocModel}
 */
let model: IDocModel;

/**
 * @summary The common arguments of the commands: the fixture, no workers, the TypeScript of the repository.
 * @type {string[]}
 */
let common: string[];

/**
 * @summary Runs the CLI from the folder that has TypeScript.
 * @param {readonly string[]} args The arguments.
 * @returns {Promise<IRunResult>} The exit code and the output.
 */
async function cli(args: readonly string[]): Promise<IRunResult> {
  const output = capture();
  const cwd = process.cwd();
  process.chdir(TYPESCRIPT_FROM);
  try {
    const code = await run(args, output);
    return { code, out: output.out(), err: output.err() };
  } finally {
    process.chdir(cwd);
  }
}

/**
 * @summary The result of one CLI run.
 */
interface IRunResult {
  /** The exit code. */
  readonly code: number;
  /** The standard output. */
  readonly out: string;
  /** The standard error. */
  readonly err: string;
}

/**
 * @summary Reads a catalog that `i18n extract` wrote.
 * @param {string} locale The locale.
 * @returns {ICatalog} The catalog.
 */
function catalogOf(locale: string): ICatalog {
  return JSON.parse(readFileSync(join(fixture.dir, 'i18n', `${locale}.json`), 'utf8')) as ICatalog;
}

/**
 * @summary Lists the files of a folder and its subfolders, but not `node_modules`, relative to it, with `/`.
 * @param {string} dir The folder.
 * @returns {Map<string, string>} The files and their text.
 */
function readTree(dir: string): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (folder: string, prefix: string): void => {
    for (const name of readdirSync(folder)) {
      if (name === 'node_modules') {
        continue;
      }
      const path = join(folder, name);
      if (statSync(path).isDirectory()) {
        walk(path, `${prefix}${name}/`);
      } else {
        files.set(`${prefix}${name}`, readFileSync(path, 'utf8'));
      }
    }
  };
  walk(dir, '');
  return files;
}

beforeAll(async () => {
  fixture = installedPnpmFixture();
  writeFileSync(
    join(fixture.dir, 'tsdocurator.config.json'),
    JSON.stringify({ locales: { source: 'en', targets: ['fr', 'ar'] } }),
  );
  common = [fixture.dir, '--workers', '0', '--typescript', 'typescript'];
  model = await createModel(fixture.dir, {
    workers: 0,
    typescript: 'typescript',
    typescriptFrom: TYPESCRIPT_FROM,
  });
}, 180_000);

afterAll(() => fixture?.remove());

describe('tsdocurator i18n extract and a build in three locales', () => {
  /**
   * @summary The key of the summary of the function `sum`.
   * @type {string}
   */
  let sumKey: string;

  it('writes a catalog for each target, with every part and no translation', async () => {
    const result = await cli(['i18n', 'extract', ...common]);
    expect(result.err).toBe('');
    expect(result.code).toBe(0);
    expect(result.out).toMatch(/^fr: 0 of (\d+) parts translated, \1 new, 0 stale, 0 obsolete\./m);
    expect(result.out).toMatch(/^ar: 0 of \d+ parts translated/m);
    const fr = catalogOf('fr');
    expect(fr.locale).toBe('fr');
    sumKey = Object.keys(fr.content ?? {}).find((key) => /:sum#summary$/.test(key)) as string;
    expect(fr.content?.[sumKey]).toMatchObject({ source: 'Adds numbers.', text: '' });
  }, 120_000);

  it('keeps translations on a second run and reports the translated parts', async () => {
    for (const [locale, text] of [
      ['fr', 'Additionne des nombres.'],
      ['ar', 'يجمع الأعداد.'],
    ] as const) {
      const catalog = catalogOf(locale);
      const content = { ...catalog.content };
      content[sumKey] = { ...(content[sumKey] as NonNullable<ICatalog['content']>[string]), text };
      writeFileSync(
        join(fixture.dir, 'i18n', `${locale}.json`),
        JSON.stringify({
          ...catalog,
          ui: { 'nav.tree': locale === 'fr' ? 'Arborescence' : 'الشجرة' },
          content,
        }),
      );
    }
    const result = await cli(['i18n', 'extract', ...common, '--locale', 'fr']);
    expect(result.code).toBe(0);
    expect(result.out).toMatch(/^fr: 1 of \d+ parts translated, 0 new, 0 stale, 0 obsolete\./m);
    expect(catalogOf('fr').content?.[sumKey]?.text).toBe('Additionne des nombres.');
    expect(catalogOf('fr').ui).toEqual({ 'nav.tree': 'Arborescence' });
  }, 120_000);

  it('rejects an unknown i18n command and a config with no targets', async () => {
    expect((await cli(['i18n', 'push', ...common])).code).toBe(2);
    expect((await cli(['i18n', 'extract', PACKAGE_DIR])).code).toBe(2);
  });

  it('builds the pages of each locale, with the language, the direction and the translations', async () => {
    const out = join(fixture.dir, '..', 'site');
    const result = await cli(['build', ...common, '--out', out]);
    expect(result.code).toBe(0);
    const files = readTree(out);
    const problems = siteProblems(files);
    expect(problems.broken).toEqual([]);

    const page = (locale: string): string => {
      const path = [...files.keys()].find((name) =>
        new RegExp(`^[^/]+/${locale}/.*lib-flat.*sum[^/]*\\.html$`).test(name),
      );
      expect(path, locale).toBeDefined();
      return files.get(path as string) as string;
    };
    const en = page('en');
    const fr = page('fr');
    const ar = page('ar');
    expect(en).toMatch(/<html lang="en" dir="ltr"/);
    expect(fr).toMatch(/<html lang="fr" dir="ltr"/);
    expect(ar).toMatch(/<html lang="ar" dir="rtl"/);

    // The translated summary, the project UI message, the built-in UI catalog.
    expect(fr).toContain('Additionne des nombres.');
    expect(fr).toContain('Arborescence');
    expect(ar).toContain('يجمع الأعداد.');
    expect(ar).toContain('الشجرة');
    expect(en).not.toContain('data-untranslated');
    // A part with no translation shows the source, marked.
    expect(fr).toMatch(
      /<p lang="en" dir="ltr" data-untranslated="[^"]+">The numbers to add\.<\/p>/,
    );

    // Alternates, the picker, the data of each locale and the script font of Arabic.
    for (const html of [en, fr, ar]) {
      for (const locale of ['en', 'fr', 'ar']) {
        expect(html).toContain(`hreflang="${locale}"`);
      }
      expect(html).toContain('class="tdc-more tdc-language"');
    }
    expect(ar).toMatch(/data\/cards\/ar\.js/);
    expect(ar).toMatch(/data\/i18n\/ar\.js/);
    expect(ar).toMatch(/Noto\+Sans\+Arabic/);
    // The site has the other fonts, so only the letters of the script come from another server.
    expect(ar).not.toMatch(/Wire\+One|Instrument\+Serif/);
    expect(fr).not.toMatch(/fonts\.googleapis\.com/);
    for (const locale of ['en', 'fr', 'ar']) {
      expect([...files.keys()].some((name) => name.endsWith(`/data/search/${locale}.js`))).toBe(
        true,
      );
      expect([...files.keys()].some((name) => name.endsWith(`/data/cards/${locale}.js`))).toBe(
        true,
      );
    }
    const cards = [...files].find(([name]) => name.endsWith('/data/cards/fr.js'))?.[1] ?? '';
    expect(cards).toContain('Additionne des nombres.');

    // The root page sends the reader to their language.
    const root = files.get('index.html') ?? '';
    expect(root).toContain('navigator.languages');
    expect(root).toMatch(/hreflang="ar"/);
  }, 180_000);
});

describe('a pseudo-locale', () => {
  /**
   * @summary The UI messages of the pseudo-locale: each English message in brackets.
   * @type {Record<string, string>}
   */
  const english = JSON.parse(
    readFileSync(join(PACKAGE_DIR, '..', 'site', 'i18n', 'en.json'), 'utf8'),
  ) as Record<string, string>;
  const pseudo = Object.fromEntries(
    Object.entries(english).map(([key, message]) => [key, `⟦${message}⟧`]),
  );

  it('shows no English UI word outside a message', () => {
    const site = generateSite(model, {
      version: '1.0.0',
      targets: ['en-XA'],
      catalogs: { 'en-XA': { locale: 'en-XA', ui: pseudo } },
    });
    // The words of the English messages, less the words that the fixture itself uses.
    const sourceText = [...readTree(fixture.dir).entries()]
      .map(([, text]) => text)
      .join(' ')
      .toLowerCase();
    const uiWords = new Set(
      Object.values(english)
        .join(' ')
        .replace(/\{[^{}]*\}/g, ' ')
        .toLowerCase()
        .match(/[a-z]{3,}/g),
    );
    for (const word of [...uiWords]) {
      if (new RegExp(`\\b${word}\\b`).test(sourceText)) {
        uiWords.delete(word);
      }
    }

    // Enough words are left for the test to mean something.
    expect(uiWords.size).toBeGreaterThan(100);

    const leaks = new Map<string, Set<string>>();
    for (const [path, html] of site.files) {
      if (!path.startsWith('1.0.0/en-XA/') || !path.endsWith('.html')) {
        continue;
      }
      const attributes = [
        ...html.matchAll(/\s(?:aria-label|title|placeholder|alt|data-untranslated)="([^"]*)"/g),
      ].map((match) => match[1]);
      let text = `${html
        .replace(/<(script|style|pre|code)\b[\s\S]*?<\/\1>/g, ' ')
        .replace(/<title>[\s\S]*?<\/title>/, ' ')
        .replace(/<[^>]*>/g, ' ')} ${attributes.join(' ')}`;
      // Messages can hold other messages: remove the innermost first.
      let before;
      do {
        before = text;
        text = text.replace(/⟦[^⟦⟧]*⟧/g, ' ');
      } while (text !== before);
      for (const word of text.toLowerCase().match(/[a-z]{3,}/g) ?? []) {
        if (uiWords.has(word)) {
          leaks.set(word, (leaks.get(word) ?? new Set()).add(path));
        }
      }
    }
    expect(Object.fromEntries([...leaks].map(([word, paths]) => [word, [...paths][0]]))).toEqual(
      {},
    );
  });

  it('has every runtime message that the page script uses', () => {
    const site = generateSite(model, { version: '1.0.0' });
    const script = readFileSync(join(PACKAGE_DIR, '..', 'site', 'assets', 'js', 'base.js'), 'utf8');
    const used = [...script.matchAll(/message\('([\w.]+)'/g)].map((match) => match[1] as string);
    expect(used.length).toBeGreaterThan(5);
    const data = site.files.get('1.0.0/data/i18n/en.js') ?? '';
    for (const key of used) {
      // A key that ends with a dot, such as `kind.`, is a prefix: the script adds the rest.
      expect(data, key).toContain(key.endsWith('.') ? `"${key}` : `"${key}":`);
    }
  });
});
