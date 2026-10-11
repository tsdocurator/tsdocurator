/**
 * @fileoverview
 * @summary End-to-end tests of milestones M5.1 and M5.2: the static site of the pnpm fixture, its theme, and the `build` command.
 * @author MathAid
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IDocModel } from '@altjsdoc/core/model';
import { generateSite, type IGeneratedSite } from '@altjsdoc/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createModel, run } from '../src/index.ts';
import {
  TYPESCRIPT_FROM,
  capture,
  installedPnpmFixture,
  siteProblems,
  type IInstalledFixture,
} from './helpers.ts';

/**
 * @summary One entry of `assets/icons/map.json`, as far as the tests read it.
 */
interface IIconEntry {
  /** The file of the icon, relative to `assets/icons/`. */
  readonly file: string;
}

/**
 * @summary The installed copy of the pnpm fixture.
 * @type {IInstalledFixture}
 */
let fixture: IInstalledFixture;

/**
 * @summary The linked model of the fixture.
 * @type {IDocModel}
 */
let model: IDocModel;

/**
 * @summary The site of the fixture, with version `1.0.0`.
 * @type {IGeneratedSite}
 */
let site: IGeneratedSite;

beforeAll(async () => {
  fixture = installedPnpmFixture();
  model = await createModel(fixture.dir, {
    workers: 0,
    typescript: 'typescript',
    typescriptFrom: TYPESCRIPT_FROM,
  });
  site = generateSite(model, { version: '1.0.0', title: 'Fixture <docs>' });
}, 180_000);

afterAll(() => fixture?.remove());

/**
 * @summary Returns a file of the site, and fails the test when it is missing.
 * @param {string} path The path of the file.
 * @returns {string} The content.
 */
function file(path: string): string {
  const content = site.files.get(path);
  expect(content, path).toBeDefined();
  return content as string;
}

describe('the static site of the pnpm fixture', () => {
  it('has the reviewed list of files', () => {
    expect([...site.files.keys()].sort()).toMatchSnapshot();
  });

  it('has no broken link or anchor, and only the known unresolved reference is plain text', () => {
    const problems = siteProblems(site.files);
    expect(problems.broken).toEqual([]);
    expect(problems.unlinked.sort()).toEqual([
      '1.0.0/en/api/@fx/lib-links/describe.html: <code>NoSuchThing</code>',
      '1.0.0/en/api/@fx/lib-links/index.html: <code>NoSuchThing</code>',
    ]);
  });

  it('writes complete pages with no absolute path of the workspace', () => {
    for (const [path, html] of site.files) {
      if (!path.endsWith('.html') || path === 'index.html') {
        continue;
      }
      expect(html, path).toMatch(/^<!doctype html>\n<html lang="en"/);
      expect(html.match(/<h1[ >]/g)?.length, path).toBe(1);
      expect(html, path).toContain('<main id="main"');
      expect(html, path).toContain('<title>');
      expect(html, path).not.toContain(fixture.dir);
      expect(html, path).not.toContain(fixture.dir.split('\\').join('/'));
    }
  });

  it('escapes the site title', () => {
    expect(file('1.0.0/en/index.html')).toContain('Fixture &lt;docs&gt;');
    expect(file('1.0.0/en/index.html')).not.toContain('Fixture <docs>');
  });

  it('writes a class page with linked signatures, member anchors and its other export places', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toContain('<a href="ICollection.html">ICollection</a>');
    for (const id of ['constructors', 'accessors', 'methods', 'peek', 'dequeue', 'size']) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain(
      '<a href="PriorityQueue.html#dequeue"><code>PriorityQueue.dequeue</code></a>',
    );
    expect(html).toContain('data-callout="deprecated"');
    expect(html).toContain(
      '<a href="collections/index.html"><code>@fx/lib-barrels/collections</code>',
    );
  });

  it('does not show private members', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).not.toContain('#heap');
    expect(html).not.toContain('id="properties"');
  });

  it('registers the sidebar data of each documented project', () => {
    const nav = file('1.0.0/data/nav/~40fx~2flib-barrels.js');
    expect(nav).toContain('window.__AJD__.nav["@fx/lib-barrels"] = [');
    expect(nav).toContain('"path":"1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html"');
    expect(site.files.has('1.0.0/data/nav/~40fx~2flib-broken.js')).toBe(false);
  });

  it('sends the root page to the overview of the version', () => {
    expect(file('index.html')).toContain('url=1.0.0/en/index.html');
  });

  it('uses only icons of the icon map, and every icon has its file', () => {
    const map = JSON.parse(file('assets/icons/map.json')) as Record<string, IIconEntry>;
    const used = new Set<string>();
    for (const [path, html] of site.files) {
      if (path.endsWith('.html')) {
        for (const match of html.matchAll(/ajd-i-([a-z-]+)/g)) {
          used.add(match[1] as string);
        }
      }
    }
    expect([...used].filter((name) => !Object.hasOwn(map, name))).toEqual([]);
    for (const entry of Object.values(map)) {
      expect(site.files.has(`assets/icons/${entry.file}`), entry.file).toBe(true);
    }
  });

  it('loads the theme script before the style sheet, and shows the icon notice', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html.indexOf('assets/js/theme.js')).toBeLessThan(html.indexOf('assets/css/site.css'));
    expect(html).toContain('href="https://fonts.googleapis.com/css2?family=Instrument+Serif');
    expect(html).toContain('class="ajd-banner ajd-icons-notice"');
    expect(html).toContain('href="../../../../../assets/icons/LICENSE-jetbrains-icons.txt"');
    expect(site.warnings).toHaveLength(1);
  });

  it('marks the current package, module and symbol, and stacks the type-parameter icon', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toContain('<a href="index.html" aria-current="true">@fx/lib-barrels</a>');
    expect(html).toContain('aria-current="true" title="@fx/lib-barrels">.</a>');
    expect(html).toMatch(
      /<a href="PriorityQueue.html" aria-current="page">[^]*?PriorityQueue<\/span><\/a>/,
    );
    expect(html).toContain(
      '<span class="ajd-stack"><span class="ajd-icon ajd-i-class" aria-hidden="true"></span><span class="ajd-icon ajd-i-type-parameter" aria-hidden="true"></span></span><h1>PriorityQueue&lt;T&gt;</h1>',
    );
    expect(html).toContain('<li class="ajd-badge" data-badge="exported">');
  });

  it('lists the members of each group under "On this page"', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toContain(
      '<li><a href="#methods">Methods</a><ul><li><a href="#enqueue">enqueue()</a></li><li><a href="#dequeue">dequeue()</a></li>',
    );
  });

  it('opens the sidebar as a drawer with no script', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toContain('<a class="ajd-menu" href="#ajd-nav" aria-label="Open the navigation">');
    expect(html).toContain('<nav class="ajd-sidebar" id="ajd-nav" aria-label="Symbols">');
  });
});

describe('altjsdoc build', () => {
  it('writes the site, and refuses a folder that it did not make', async () => {
    const parent = mkdtempSync(join(tmpdir(), 'altjsdoc-build-'));
    try {
      const out = join(parent, 'site');
      const output = capture();
      const args = [
        'build',
        fixture.dir,
        '--out',
        out,
        '--workers',
        '0',
        '--typescript',
        'typescript',
      ];
      const cwd = process.cwd();
      process.chdir(TYPESCRIPT_FROM);
      try {
        expect(await run(args, output)).toBe(0);
        expect(output.err()).toMatch(/^Wrote \d+ files to /);
        // The version folder and the title come from the root package.json of the fixture.
        const overview = readFileSync(join(out, '0.0.0', 'en', 'index.html'), 'utf8');
        expect(overview).toContain('<title>Overview · fx-pnpm-workspace</title>');

        writeFileSync(join(parent, 'keep.txt'), 'x');
        expect(await run([...args.slice(0, 3), parent, ...args.slice(4)], capture())).toBe(1);
        expect(existsSync(join(parent, '0.0.0'))).toBe(false);
      } finally {
        process.chdir(cwd);
      }
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  }, 180_000);
});
