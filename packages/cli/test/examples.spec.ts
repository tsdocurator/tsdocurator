/**
 * @fileoverview
 * @summary End-to-end tests of milestone M8.2: the example files of the pnpm fixture in the model, on their module pages and in the search, and the Markdown of doc comments.
 * @author MathAid
 */

import type { IDocModel } from '@altjsdoc/core/model';
import { generateSite, type IGeneratedSite } from '@altjsdoc/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createModel } from '../src/index.ts';
import {
  TYPESCRIPT_FROM,
  installedPnpmFixture,
  loadSearch,
  schemaErrors,
  siteProblems,
  type IInstalledFixture,
} from './helpers.ts';

/**
 * @summary The source folder of the package with the examples.
 * @type {string}
 */
const SRC = 'packages/lib-barrels/src';

/**
 * @summary The installed copy of the pnpm fixture.
 * @type {IInstalledFixture}
 */
let fixture: IInstalledFixture;

/**
 * @summary The linked model of the fixture, with its examples.
 * @type {IDocModel}
 */
let model: IDocModel;

/**
 * @summary The site of the fixture, in English and French.
 * @type {IGeneratedSite}
 */
let site: IGeneratedSite;

/**
 * @summary Returns a page of the package with the examples.
 * @param {string} path The path in the folder of the package.
 * @param {string} [locale] The locale. Default: `en`.
 * @returns {string} The HTML.
 */
function page(path: string, locale = 'en'): string {
  const content = site.files.get(`1.0.0/${locale}/api/@fx/lib-barrels/${path}`);
  expect(content, path).toBeDefined();
  return content as string;
}

/**
 * @summary Returns the ids of the examples that a page shows.
 * @param {string} html The page.
 * @returns {string[]} The ids of the elements, in order.
 */
function examplesOf(html: string): string[] {
  return [...html.matchAll(/ajd-example-item" id="([^"]+)"/g)].map((match) => match[1] as string);
}

beforeAll(async () => {
  fixture = installedPnpmFixture();
  model = await createModel(fixture.dir, {
    workers: 0,
    typescript: 'typescript',
    typescriptFrom: TYPESCRIPT_FROM,
  });
  site = generateSite(model, {
    version: '1.0.0',
    title: 'Fixture',
    targets: ['fr'],
  });
}, 180_000);

afterAll(() => fixture?.remove());

describe('the examples in the model', () => {
  it('has the example files and their problems, and matches the schema', () => {
    expect(model.examples?.map((file) => [file.path, file.examples.length])).toEqual([
      [`${SRC}/EXAMPLES.md`, 1],
      [`${SRC}/collections/EXAMPLES.md`, 3],
      [`${SRC}/collections/priority-queue.example.md`, 1],
      [`${SRC}/text/EXAMPLES.md`, 1],
    ]);
    const problems = model.diagnostics
      .filter((entry) => entry.source === 'example')
      .map((entry) => `${entry.code} ${entry.file}:${entry.line}`);
    expect(problems.sort()).toEqual([
      `example-id ${SRC}/text/EXAMPLES.md:5`,
      `example-marker ${SRC}/collections/EXAMPLES.md:42`,
      `example-runtime ${SRC}/text/EXAMPLES.md:5`,
      `unresolved-link ${SRC}/text/EXAMPLES.md:9`,
    ]);
    expect(schemaErrors(JSON.parse(JSON.stringify(model)))).toEqual([]);
  });

  it('has no page for an example file, and no resource', () => {
    expect((model.resources ?? []).filter((entry) => /example/i.test(entry.path))).toEqual([]);
  });
});

describe('the examples on the pages', () => {
  it('shows every example one time, on the page of its folder or of the entry point above it', () => {
    // `text` is a namespace of the root entry point, so the root page has its examples.
    expect(examplesOf(page('index.html'))).toEqual([
      'example-lib-barrels-limit',
      'example-collections-jobs-2',
    ]);
    const collections = examplesOf(page('collections/index.html'));
    expect(collections).toHaveLength(4);
    expect(collections.slice(0, 2)).toEqual([
      'example-collections-jobs',
      'example-collections-page',
    ]);
    const shown = [...site.files]
      .filter(([path]) => path.startsWith('1.0.0/en/') && path.endsWith('.html'))
      .flatMap(([, html]) => examplesOf(html));
    expect(shown).toHaveLength(6);
  });

  it('shows the title, the runtime, the text, the files and the output', () => {
    const html = page('collections/index.html');
    expect(html).toContain(
      '<h3 class="ajd-example-file-title">collections <code class="ajd-example-place">src/collections</code></h3>',
    );
    expect(html).toContain('<span>Run the jobs with the lowest rank first</span>');
    expect(html).toContain('data-runtime="any">Any runtime</span>');
    expect(html).toContain('data-runtime="browser">Browser only</span>');
    expect(html).toMatch(/A <strong>scheduler<\/strong> runs the jobs in this order:<\/p>\s*<ol>/);
    expect(html).toContain('<figcaption><code>rank.ts</code></figcaption>');
    expect(html).toContain('const jobs = new PriorityQueue&lt;number&gt;(byRank);');
    expect(html).toMatch(
      /ajd-example-output"><figcaption>Output<\/figcaption><pre[^>]*><code>1<\/code><\/pre>/,
    );
    expect(html).toContain('The second file has the comparator.');
    // The output of a program is text, never HTML.
    expect(page('index.html')).toContain('<code>&lt;b&gt;in range&lt;/b&gt;</code>');
    expect(page('index.html')).not.toContain('<b>in range');
  });

  it('links the text of the examples to symbols, resources and other examples', () => {
    const html = page('index.html');
    expect(html).toContain('<a href="../../../resources/docs/GUIDE.html#install">guide</a>');
    expect(html).toContain(
      '<a href="collections/index.html#examples-packages-lib-barrels-src-collections">collections</a>',
    );
    expect(html).toMatch(/<a href="limit\.html"><bdi>limit/);
    expect(html).toContain('<span class="ajd-unlinked"><bdi>NoSuchExample</bdi></span>');
    const broken = siteProblems(site.files, site.copies).broken;
    expect(broken.filter((link) => link.includes('example'))).toEqual([]);
  });

  it('lists the examples in "On this page", and starts open when there are few', () => {
    const html = page('index.html');
    expect(html).toContain('<a href="#examples">Examples</a>');
    expect(html).toContain('id="example-lib-barrels-limit" open>');
    // Two files: the contents list the files, not each example.
    expect(page('collections/index.html')).toContain(
      '<a href="#examples-packages-lib-barrels-src-collections">collections</a>',
    );
  });

  it('starts closed on a page with many examples', () => {
    const files = (model.examples ?? []).map((entry) => ({
      ...entry,
      examples: [1, 2, 3].flatMap((count) =>
        entry.examples.map((example) => ({ ...example, id: `${example.id}-${count}` })),
      ),
    }));
    const many = generateSite({ ...model, examples: files }, { version: '1.0.0' });
    const html = many.files.get('1.0.0/en/api/@fx/lib-barrels/index.html') ?? '';
    expect(html).toContain('id="example-lib-barrels-limit-1"><summary>');
  });

  it('marks the text as not translated in another locale, and translates the labels', () => {
    const html = page('collections/index.html', 'fr');
    expect(html).toContain('Exemples');
    expect(html).toMatch(
      /<section class="ajd-example-file"[^>]* lang="en" dir="ltr" data-untranslated="[^"]+">/,
    );
    expect(html).toContain('<figcaption lang="fr" dir="ltr">Sortie</figcaption>');
  });

  it('finds an example in the search by its title', () => {
    const { index, query } = loadSearch(site, '1.0.0/data/search/en.js');
    const row = index.entries.find((entry) => entry[0] === 'Take the largest value');
    expect(row?.[1]).toBe('');
    expect(index.kinds[row?.[2] ?? -1]).toBe('example');
    expect(index.pages[row?.[3] ?? -1]).toBe('api/@fx/lib-barrels/collections/index.html');
    expect(query('largest')[0]?.name).toBe('Take the largest value');
  });
});

describe('the example options', () => {
  it('leaves out files, or reads none', () => {
    const none = generateSite({ ...model, examples: [] }, { version: '1.0.0' });
    expect(none.files.get('1.0.0/en/api/@fx/lib-barrels/index.html')).not.toContain(
      'id="examples"',
    );
  });

  it('reads no example file when the option is false', async () => {
    const without = await createModel(fixture.dir, {
      workers: 0,
      typescript: 'typescript',
      typescriptFrom: TYPESCRIPT_FROM,
      examples: false,
    });
    expect(without.examples).toEqual([]);
    expect(without.diagnostics.filter((entry) => entry.source === 'example')).toEqual([]);
  }, 180_000);
});
