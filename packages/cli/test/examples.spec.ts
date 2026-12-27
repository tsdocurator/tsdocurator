/**
 * @fileoverview
 * @summary End-to-end tests of milestone M8.2: the example files of the pnpm fixture in the model, on their module pages and in the search, and the Markdown of doc comments.
 * @author MathAid
 */

import type { IDocModel } from '@tsdocurator/core/model';
import { environmentHash } from '@tsdocurator/runner-protocol';
import { generateSite, type IGeneratedSite } from '@tsdocurator/site';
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
  return [...html.matchAll(/tdc-example-item" id="([^"]+)"/g)].map((match) => match[1] as string);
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
  it('shows every example one time, on the page of its folder', () => {
    expect(examplesOf(page('index.html'))).toEqual(['example-lib-barrels-limit']);
    // `text` is a namespace of the root entry point. Its barrel has a page, with its examples.
    expect(examplesOf(page('src/text/index.ts/index.html'))).toEqual([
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
      '<h3 class="tdc-example-file-title">collections <code class="tdc-example-place">src/collections</code></h3>',
    );
    expect(html).toContain('<span>Run the jobs with the lowest rank first</span>');
    expect(html).toContain('data-runtime="any">Any runtime</span>');
    expect(html).toContain('data-runtime="browser">Browser only</span>');
    expect(html).toMatch(/A <strong>scheduler<\/strong> runs the jobs in this order:<\/p>\s*<ol>/);
    expect(html).toContain('<figcaption><code>rank.ts</code></figcaption>');
    // The spans of the colors are between the words of the code.
    expect(html.replace(/<\/?span[^>]*>/g, '')).toContain(
      'const jobs = new PriorityQueue&lt;number&gt;(byRank);',
    );
    expect(html).toMatch(
      /tdc-example-output"><figcaption>Output<\/figcaption><pre[^>]*><code>1<\/code><\/pre>/,
    );
    expect(html).toContain('The second file has the comparator.');
    // The output of a program is text, never HTML.
    expect(page('index.html')).toContain('<code>&lt;b&gt;in range&lt;/b&gt;</code>');
    expect(page('index.html')).not.toContain('<b>in range');
  });

  it('links the text of the examples to symbols, resources and other examples', () => {
    const html = page('index.html');
    expect(html).toContain('<a href="../../../resources/docs/GUIDE.html#install">guide</a>');
    expect(html).toMatch(/<a href="limit\.html"><bdi>limit/);
    expect(html).toContain(
      '<a href="collections/index.html#examples-packages-lib-barrels-src-collections">collections</a>',
    );
    expect(page('src/text/index.ts/index.html')).toContain(
      '<span class="tdc-unlinked"><bdi>NoSuchExample</bdi></span>',
    );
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
    const html = many.files.get('1.0.0/en/api/@fx/lib-barrels/collections/index.html') ?? '';
    expect(html).toContain('id="example-collections-jobs-1"><summary>');
  });

  it('marks the text as not translated in another locale, and translates the labels', () => {
    const html = page('collections/index.html', 'fr');
    expect(html).toContain('Exemples');
    expect(html).toMatch(
      /<section class="tdc-example-file"[^>]* lang="en" dir="ltr" data-untranslated="[^"]+">/,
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

describe('the playground', () => {
  /** A manifest from Windows. */
  const manifest = '{\r\n  "dependencies": {}\r\n}\r\n';

  /** The options with one environment, for one of the example files. */
  const playground = {
    server: 'wss://run.example.com/?a=1&b=2',
    sandbox: 'https://docs-sandbox.example.net/?a=1&b=2',
    environments: [{ manifest, files: [`${SRC}/collections/**`] }],
  };

  it('is not in a site with no server', () => {
    expect(page('collections/index.html')).not.toMatch(/data-(?:runner|play|sandbox|environment)/);
    const extra = [...site.files.keys()].filter((path) =>
      /js\/(?:playground|runner-client|console-format|vendor\/webkrnl\/transport)/.test(path),
    );
    expect(extra).toEqual([]);
    expect(site.files.get('1.0.0/data/i18n/en.js')).not.toContain('playground.');
  });

  it('marks the examples that can run, and gives the environment', () => {
    const { files } = generateSite(model, { version: '1.0.0', targets: ['fr'], playground });
    const html = files.get('1.0.0/en/api/@fx/lib-barrels/collections/index.html') ?? '';
    const [, path = '', hash = ''] =
      /data-runner="wss:\/\/run\.example\.com\/\?a=1&amp;b=2" data-sandbox="https:\/\/docs-sandbox\.example\.net\/\?a=1&amp;b=2" data-environment="([^"]+)" data-environment-hash="([^"]+)"/.exec(
        html,
      ) ?? [];
    expect(path).toMatch(/^(?:\.\.\/)+data\/environments\/[0-9a-f]{16}\.json$/);
    // The text of the site has the hash that the server computes again.
    const text = files.get(`1.0.0/${path.replace(/^(?:\.\.\/)+/, '')}`) ?? '';
    expect(text).toBe('{\n  "dependencies": {}\n}\n');
    expect(environmentHash(text)).toBe(hash);
    const marks = [...html.matchAll(/data-play="([^"]*)"[\s\S]*?data-runtime="(\w+)"/g)];
    expect(marks.map((match) => [match[2], match[1]])).toEqual(
      expect.arrayContaining([
        ['any', 'node web'],
        ['browser', 'web'],
      ]),
    );
    expect(html).toContain('<figure class="tdc-example-block" data-file="rank.ts">');
    expect(html).toContain('<figcaption>Expected output</figcaption>');
    // The sandbox page is not in the site: on this origin, a program could read its storage (R-22).
    expect([...files].filter(([, text]) => text.includes('data-origin='))).toEqual([]);
    // Another example file uses the packages of the server.
    const root = files.get('1.0.0/en/api/@fx/lib-barrels/index.html') ?? '';
    expect(root).toContain('data-runner=');
    expect(root).not.toContain('data-environment');
    expect(
      [...files.keys()].filter((each) => each.startsWith('1.0.0/assets/js/playground')),
    ).toEqual(['1.0.0/assets/js/playground-frame.js', '1.0.0/assets/js/playground.js']);
    expect(files.get('1.0.0/data/i18n/fr.js')).toContain('"playground.run":["Exécuter"]');
  });

  it('has no mark for an example that never runs, or that has no runtime', () => {
    const only = generateSite(model, {
      version: '1.0.0',
      playground: { server: playground.server, runtimes: ['node'] },
    });
    const html = [...only.files]
      .filter(([path]) => path.endsWith('.html'))
      .map(([, text]) => text)
      .join('');
    const marks = [
      ...html.matchAll(
        /<details class="tdc-accordion tdc-example-item"([^>]*)>.*?data-runtime="(\w+)"/g,
      ),
    ];
    expect(marks.length).toBeGreaterThan(3);
    for (const [, attributes = '', runtime] of marks) {
      expect(attributes.includes('data-play="node"'), runtime).toBe(runtime === 'any');
    }
    expect(html).not.toContain('data-sandbox');
  });
});
