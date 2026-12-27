/**
 * @fileoverview
 * @summary End-to-end tests of milestone M8.3 on the pnpm fixture: translated resources and examples in French, with a whole-file translation, and in Arabic.
 * @author MathAid
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { IDocModel } from '@tsdocurator/core/model';
import { documentHash } from '@tsdocurator/resources';
import {
  contentSources,
  extractCatalog,
  generateSite,
  type ICatalog,
  type IGeneratedSite,
} from '@tsdocurator/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createModel, run } from '../src/index.ts';
import {
  TYPESCRIPT_FROM,
  capture,
  installedPnpmFixture,
  loadSearch,
  schemaErrors,
  siteProblems,
  type IInstalledFixture,
} from './helpers.ts';

/**
 * @summary The installed copy of the pnpm fixture.
 * @type {IInstalledFixture}
 */
let fixture: IInstalledFixture;

/**
 * @summary The linked model, with the translations for French and Arabic.
 * @type {IDocModel}
 */
let model: IDocModel;

/**
 * @summary The site in English, French and Arabic.
 * @type {IGeneratedSite}
 */
let site: IGeneratedSite;

/**
 * @summary Some French translations, by source text. The other parts have none.
 * @type {Readonly<Record<string, string>>}
 */
const FRENCH: Readonly<Record<string, string>> = {
  Roadmap: 'Feuille de route',
  Queues: 'Files',
  '**Status: done.** The priority queue and the ring buffer.':
    '**Statut : terminé.** La file de priorité et le tampon circulaire.',
  'The main class is {@link PriorityQueue}. Its source is [`index.ts`](packages/lib-barrels/src/index.ts).':
    'Voir {@link PriorityQueue | la file} et [`index.ts`](packages/lib-barrels/src/index.ts). <script>x</script>',
  'Keep a number in its limits': 'Garder un nombre dans ses limites',
  'A slider gives values outside its range. {@link limit} moves them back.':
    'Un curseur sort de ses limites. {@link limit} le ramène.',
};

/**
 * @summary Makes a catalog as `i18n extract` does, and fills some of its entries.
 * @param {string} locale The locale.
 * @param {Readonly<Record<string, string>>} texts The translations, by source text.
 * @returns {ICatalog} The catalog.
 */
function catalogOf(locale: string, texts: Readonly<Record<string, string>>): ICatalog {
  const { catalog } = extractCatalog(undefined, locale, contentSources(model, locale));
  const content = Object.entries(catalog.content ?? {}).map(
    ([key, entry]) =>
      [
        key,
        key.startsWith('res:') ? { ...entry, text: texts[entry.source] ?? '' } : entry,
      ] as const,
  );
  return { ...catalog, content: Object.fromEntries(content) };
}

/**
 * @summary Returns a page of the site.
 * @param {string} path The path under the version folder.
 * @returns {string} The HTML.
 */
function page(path: string): string {
  const html = site.files.get(`1.0.0/${path}`);
  expect(html, path).toBeDefined();
  return html as string;
}

beforeAll(async () => {
  fixture = installedPnpmFixture();
  const options = {
    workers: 0,
    typescript: 'typescript',
    typescriptFrom: TYPESCRIPT_FROM,
    resources: { locales: ['fr', 'ar'] },
  };
  // The French guide knows an older source.
  const guide = join(fixture.dir, 'docs', 'GUIDE.fr.md');
  writeFileSync(
    guide,
    readFileSync(guide, 'utf8').replace('---\n', '---\nsourceHash: "000000000000"\n'),
  );
  model = await createModel(fixture.dir, options);
  site = generateSite(model, {
    version: '1.0.0',
    title: 'Fixture',
    targets: ['fr', 'ar'],
    catalogs: { fr: catalogOf('fr', FRENCH), ar: catalogOf('ar', { Install: 'التثبيت' }) },
  });
}, 180_000);

afterAll(() => fixture?.remove());

describe('the parts that i18n extract lists', () => {
  it('has the parts of resources and examples, but not of a file with a whole-file translation', () => {
    const keys = (locale?: string): string[] =>
      contentSources(model, locale)
        .map((part) => part.key)
        .filter((key) => key.startsWith('res:'));
    const guide = (key: string): boolean => key.startsWith('res:docs/GUIDE.md#');
    expect(keys('fr').some(guide)).toBe(false);
    expect(keys('ar').filter(guide)).toHaveLength(7);
    expect(keys()).toEqual(keys('ar'));
    expect(keys('fr').some((key) => key.includes('/lib-barrels/src/EXAMPLES.md#'))).toBe(true);
    expect(new Set(keys('ar')).size).toBe(keys('ar').length);
    expect(keys('fr').every((key) => /^res:[^#]+\.md#[0-9a-f]{12}$/.test(key))).toBe(true);
    // The title of this README is a package name.
    const texts = contentSources(model, 'ar').map((part) => part.text);
    expect(texts).not.toContain('@fx/lib-barrels');
    expect(texts.some((text) => text.includes('console.log'))).toBe(false);
  });

  it('is in the model, which matches the schema', () => {
    const guide = model.resources?.find((resource) => resource.path === 'docs/GUIDE.md');
    expect(guide?.translations['fr']).toMatchObject({
      path: 'docs/GUIDE.fr.md',
      state: 'outdated',
    });
    expect(guide?.translations['ar']).toBeUndefined();
    expect(schemaErrors(JSON.parse(JSON.stringify(model)))).toEqual([]);
    expect(model.diagnostics.map((each) => each.code)).toContain('outdated-translation');
  });
});

describe('a resource with a whole-file translation', () => {
  it('shows the translation with the section ids of the source', () => {
    const html = page('fr/resources/docs/GUIDE.html');
    expect(html).toContain('<h1 class="tdc-heading-text">Bien démarrer</h1>');
    expect(html).toContain('<title>Bien démarrer');
    expect(html).toContain(
      '<h2 id="install"><span class="tdc-anchor" id="installer"></span>Installer</h2>',
    );
    expect(html).toContain('<li><a href="#use-a-queue">Utiliser une file</a></li>');
    expect(html).toContain('<code>docs/GUIDE.fr.md</code>');
    expect(html).toMatch(/PriorityQueue\.html">file de priorité<\/a>/);
    expect(html).not.toContain('data-untranslated=');
  });

  it('says that the source changed, and links to it', () => {
    const html = page('fr/resources/docs/GUIDE.html');
    expect(html).toMatch(
      /<div class="tdc-callout" data-callout="outdated"><p>Le document source .* <a href="\.\.\/\.\.\/\.\.\/en\/resources\/docs\/GUIDE\.html" hreflang="en">/,
    );
    expect(page('ar/resources/docs/GUIDE.html')).not.toContain('data-callout="outdated"');
  });

  it('links from a translation to its source, and works in the other direction', () => {
    expect(page('fr/resources/docs/GUIDE.html')).toContain(
      '<a href="../../../en/resources/docs/GUIDE.html">English version</a>',
    );
    // The same page in another language, and the other documents in the same language.
    expect(page('fr/resources/docs/GUIDE.html')).toContain('<a href="notes/LINKS.html">notes</a>');
    expect(site.files.has('1.0.0/fr/resources/docs/GUIDE.fr.html')).toBe(false);
  });
});

describe('a resource with catalog entries', () => {
  it('shows the translations, and the rest in the source language with the note', () => {
    const html = page('fr/resources/docs/ROADMAP.html');
    expect(html).toContain('<h1 class="tdc-heading-text">Feuille de route</h1>');
    expect(html).toContain('<h2 id="queues">Files</h2>');
    expect(html).toContain('<strong>Statut : terminé.</strong> La file de priorité');
    expect(html).toContain(
      '<h2 id="streams" lang="en" dir="ltr" data-untranslated-heading="Non traduit">Streams</h2>',
    );
    expect(html).toContain('<p lang="en" dir="ltr" data-untranslated="Non traduit">');
    // The contents and the status table say the language of a heading with no translation.
    expect(html).toContain('<a href="#queues">Files</a>');
    expect(html).toContain('<a href="#streams" lang="en" dir="ltr">Streams</a>');
  });

  it('finds the status in the source text, and shows it in the language of the page', () => {
    expect(page('fr/resources/docs/ROADMAP.html')).toContain(
      '<span class="tdc-status" data-state="done">Terminé</span>',
    );
    expect(page('ar/resources/docs/ROADMAP.html')).toContain(
      '<span class="tdc-status" data-state="active">قيد التنفيذ</span>',
    );
    expect(page('en/resources/docs/ROADMAP.html')).toContain(
      '<span class="tdc-status" data-state="active">in progress</span>',
    );
  });

  it('keeps the links and the references of a translation, and its HTML is text', () => {
    const html = page('fr/resources/README.html');
    expect(html).toMatch(/Voir <a href="[^"]*PriorityQueue\.html">la file<\/a>/);
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(html).not.toContain('<script>x');
  });

  it('marks a document with no translation one time', () => {
    const html = page('fr/resources/docs/CHANGELOG.html');
    expect(html).toContain(
      '<div class="tdc-document tdc-changelog" lang="en" dir="ltr" data-untranslated="Non traduit">',
    );
    expect(html.split('data-untranslated').length - 1).toBe(1);
    expect(html).toContain('<h1 class="tdc-heading-text"><span lang="en" dir="ltr">Changelog');
    expect(page('en/resources/docs/CHANGELOG.html')).not.toContain('data-untranslated');
  });

  it('has the same section ids in every locale, and no broken link', () => {
    const ids = (locale: string): string[] =>
      [...page(`${locale}/resources/docs/GUIDE.html`).matchAll(/<h2 id="([^"]+)"/g)].map(
        (match) => match[1] as string,
      );
    expect(ids('fr')).toEqual(ids('en'));
    expect(ids('ar')).toEqual(ids('en'));
    const broken = siteProblems(site.files, site.copies).broken.filter((link) =>
      link.includes('/resources'),
    );
    expect(broken).toEqual([]);
  });
});

describe('the examples', () => {
  it('have translated titles and texts, and the code as it is', () => {
    const html = page('fr/api/@fx/lib-barrels/index.html');
    expect(html).toContain('<span>Garder un nombre dans ses limites</span>');
    expect(html).toMatch(
      /Un curseur sort de ses limites\. <a href="limit\.html"><bdi>limit<\/bdi>/,
    );
    // The spans of the colors are between the words of the code.
    expect(html.replace(/<\/?span[^>]*>/g, '')).toContain('console.log(limit(12, 0, 10)');
    // The intro of the same file has no translation, so it has the note.
    expect(html).toMatch(
      /<div class="tdc-document tdc-example-text" lang="en" dir="ltr" data-untranslated="Non traduit"><p>Real uses/,
    );
    // The file of another folder has none at all: one note, and labels in the page language.
    expect(page('fr/api/@fx/lib-barrels/src/text/index.ts/index.html')).toMatch(
      /<section class="tdc-example-file" id="[^"]*text" lang="en" dir="ltr" data-untranslated="Non traduit">/,
    );
    expect(page('en/api/@fx/lib-barrels/index.html')).not.toContain('data-untranslated');
  });
});

describe('the search index', () => {
  it('has the titles and the headings in the language of the page', () => {
    const { index, query } = loadSearch(site, '1.0.0/data/search/fr.js');
    const names = index.entries.map((entry) => entry[0]);
    expect(names).toEqual(
      expect.arrayContaining([
        'Bien démarrer',
        'Utiliser une file',
        'Feuille de route',
        'Files',
        'Garder un nombre dans ses limites',
      ]),
    );
    expect(names).not.toContain('Getting started');
    expect(query('Utiliser une file')[0]?.name).toBe('Utiliser une file');
  });
});

describe('tsdocurator i18n extract', () => {
  it('lists the whole-file translations with the hash of their source', async () => {
    const output = capture();
    const cwd = process.cwd();
    process.chdir(TYPESCRIPT_FROM);
    try {
      const args = ['i18n', 'extract', fixture.dir, '--locale', 'fr', '--workers', '0'];
      expect(await run([...args, '--typescript', 'typescript'], output)).toBe(0);
    } finally {
      process.chdir(cwd);
    }
    const guide = model.resources?.find((resource) => resource.path === 'docs/GUIDE.md');
    const hash = documentHash(guide?.title ?? '', guide?.body ?? '');
    expect(output.out()).toContain(
      `  whole file: docs/GUIDE.fr.md is older than its source. Check it, then set sourceHash: "${hash}" in its front matter.\n`,
    );
  }, 120_000);
});
