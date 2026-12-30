/**
 * @fileoverview
 * @summary End-to-end tests: the static site of the pnpm fixture, its theme, and the `build` command.
 * @author MathAid
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';

import type { IDocModel } from '@tsdocurator/core/model';
import { generateSite, type IGeneratedSite, type ISearchIndex } from '@tsdocurator/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createModel, run } from '../src/index.ts';
import {
  TYPESCRIPT_FROM,
  capture,
  installedPnpmFixture,
  loadSearch,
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
    const problems = siteProblems(site.files, site.copies);
    expect(problems.broken).toEqual([]);
    expect(problems.unlinked.sort()).toEqual([
      // An example of the fixture has a reference that does not resolve, on purpose.
      '1.0.0/en/api/@fx/lib-barrels/src/text/index.ts/index.html: <bdi>NoSuchExample</bdi>',
      '1.0.0/en/api/@fx/lib-links/describe.html: <code>NoSuchThing</code>',
      '1.0.0/en/api/@fx/lib-links/index.html: <code>NoSuchThing</code>',
      // The index repeats the summary of describe().
      '1.0.0/en/index-all.html: <code>NoSuchThing</code>',
      // The links of the notes of the fixture that the site does not have, on purpose.
      '1.0.0/en/resources/docs/notes/LINKS.html: <bdi>NoSuchSymbol</bdi>',
      '1.0.0/en/resources/docs/notes/LINKS.html: link out',
      '1.0.0/en/resources/docs/notes/LINKS.html: missing page',
      '1.0.0/en/resources/docs/notes/LINKS.html: secret',
    ]);
  });

  it('has a link for every module in the menus, so no barrel is out of reach', () => {
    for (const [path, html] of site.files) {
      if (path.startsWith('1.0.0/en/api/') && path.endsWith('/index.html')) {
        // Only a folder of an application has no page, because it has no file.
        const plain = [...html.matchAll(/<span class="tdc-tree-label">(.*?)<\/span><\/span>/g)];
        expect(
          plain.filter(([, label]) => !label?.includes('tdc-i-modules')),
          path,
        ).toEqual([]);
      }
    }
  });

  it('shows a barrel under its entry point, with its docs and a link to each symbol that it exports', () => {
    const root = file('1.0.0/en/api/@fx/lib-barrels/index.html');
    expect(root).toMatch(
      /id="modules" open>.*<a href="src\/text\/index\.ts\/index\.html">.*<code>text<\/code><\/a><p[^>]*>Text helpers\./s,
    );
    const html = file('1.0.0/en/api/@fx/lib-barrels/src/text/index.ts/index.html');
    expect(html).toContain('<h1>src/text</h1>');
    expect(html).toContain('The root entry point exports this barrel as the namespace');
    expect(html).toMatch(
      /<li><a href="\.\.\/\.\.\/\.\.\/index\.html">@fx\/lib-barrels<\/a><\/li><li aria-current="page">text<\/li>/,
    );
    // The page of the symbol is on the entry point, with the name that a user imports.
    expect(html).toMatch(
      /<a href="\.\.\/\.\.\/\.\.\/text\.padStart\.html">(?:<span[^>]*><\/span>)*<code>padStart<\/code>/,
    );
    // The menu is open at the barrel.
    expect(html).toContain(
      '<span class="tdc-more-current"><span class="tdc-more-name">text</span></span>',
    );
  });

  it('lists on an entry point the symbols whose page is on the root entry point', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/collections/index.html');
    expect(html).toMatch(/<a href="\.\.\/PriorityQueue\.html">(?:<span[^>]*><\/span>)*<code>/);
    // The sidebar has the same list.
    expect(html).toMatch(/tdc-side-list">.*<a href="\.\.\/PriorityQueue\.html">/s);
  });

  it('lists the modules of an application by folder, because it has no entry points', () => {
    const html = file('1.0.0/en/api/@fx/web-app/index.html');
    const list = html.slice(html.indexOf('id="modules"'));
    expect(list).toMatch(/<a href="src\/routes\/index\.ts\/index\.html">.*?<code>src\/routes</);
    expect(list).toMatch(/<code>src\/services<\/code><\/span><ul/);
    expect(list).toMatch(/<a href="src\/services\/greeter\.ts\/index\.html">.*?<code>greeter\.ts</);
    expect(html).toContain('<div class="tdc-bar-section tdc-modules">');
    expect(html).not.toContain('id="entry-points"');
    expect(file('1.0.0/en/api/@fx/web-app/src/routes/home.ts/index.html')).toContain(
      '<h1>src/routes/home.ts</h1>',
    );
  });

  it('writes complete pages with no absolute path of the workspace', () => {
    for (const [path, html] of site.files) {
      if (!path.endsWith('.html') || !path.startsWith('1.0.0/')) {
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
    expect(nav).toContain('window.__TDC__.nav["@fx/lib-barrels"] = [');
    // Relative to the locale folder, so every locale of the version shares the file.
    expect(nav).toContain('"path":"api/@fx/lib-barrels/PriorityQueue.html"');
    expect(site.files.has('1.0.0/data/nav/~40fx~2flib-broken.js')).toBe(false);
  });

  it('sends the root page to the overview of the version', () => {
    expect(file('index.html')).toContain('url=1.0.0/en/index.html');
  });

  it('uses only icons of the icon map, and every icon has its file', () => {
    const map = JSON.parse(file('1.0.0/assets/icons/map.json')) as Record<string, IIconEntry>;
    const used = new Set<string>();
    for (const [path, html] of site.files) {
      if (path.endsWith('.html')) {
        for (const match of html.matchAll(/tdc-i-([a-z-]+)/g)) {
          used.add(match[1] as string);
        }
      }
    }
    expect([...used].filter((name) => !Object.hasOwn(map, name))).toEqual([]);
    for (const entry of Object.values(map)) {
      expect(site.files.has(`1.0.0/assets/icons/${entry.file}`), entry.file).toBe(true);
    }
  });

  it('loads the theme script before the style sheet, and shows the icon notice', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html.indexOf('assets/js/theme.js')).toBeLessThan(html.indexOf('assets/css/site.css'));
    expect(html).toContain('class="tdc-banner tdc-icons-notice"');
    expect(html).toContain('href="../../../../assets/icons/LICENSE-jetbrains-icons.txt"');
    expect(site.warnings).toHaveLength(1);
  });

  it('has its fonts, so no page asks another server for them', () => {
    for (const [path, html] of site.files) {
      if (path.endsWith('.html')) {
        expect(html, path).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/);
      }
    }
    const fonts = [...site.copies].filter(([path]) => path.startsWith('1.0.0/assets/fonts/'));
    expect(fonts.length).toBeGreaterThan(3);
    expect(fonts.every(([, source]) => isAbsolute(source) && existsSync(source))).toBe(true);
    const css = file('1.0.0/assets/css/site.css');
    for (const [, name] of css.matchAll(/url\(\.\.\/(fonts\/[^?)]+)/g)) {
      expect(site.copies.has(`1.0.0/assets/${name}`), name).toBe(true);
    }
  });

  it('marks the current package, module and symbol, and stacks the type-parameter icon', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toContain(
      '<a href="index.html" aria-current="true"><span>@fx/lib-barrels</span></a>',
    );
    expect(html).toContain('aria-current="true" title="@fx/lib-barrels">.</a>');
    expect(html).toMatch(
      /<a href="PriorityQueue.html" aria-current="page">[^]*?PriorityQueue<\/span><\/a>/,
    );
    expect(html).toContain(
      '<span class="tdc-stack"><span class="tdc-icon tdc-i-class" aria-hidden="true"></span><span class="tdc-icon tdc-i-type-parameter" aria-hidden="true"></span></span><h1>PriorityQueue&lt;T&gt;</h1>',
    );
    expect(html).toContain(
      '<li class="tdc-badge" data-badge="exported" tabindex="0" title="exported"><span class="tdc-icon tdc-icon-small tdc-i-exported" aria-hidden="true"></span><span class="tdc-badge-text">exported</span></li>',
    );
    expect(html).toContain(
      '<li class="tdc-badge" data-badge="since" tabindex="0" title="since 1.0.0"><span class="tdc-icon tdc-icon-small tdc-i-since"',
    );
  });

  it('lists the members of each group under "On this page"', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toContain(
      '<li><a href="#methods">Methods</a><ul><li><a href="#enqueue">enqueue()</a></li><li><a href="#dequeue">dequeue()</a></li>',
    );
  });

  it('puts every package and the module tree in the dropdowns of the bar', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/utils/range/range.html');
    const packages = html.slice(
      html.indexOf('<div class="tdc-bar-section tdc-packages">'),
      html.indexOf('<div class="tdc-bar-section tdc-modules">'),
    );
    expect(packages.match(/<li><a href=/g)?.length).toBe(2 * 5);
    expect(packages).toContain(
      // The visible label is part of the name of the control (WCAG 2.5.3).
      '<summary><span class="tdc-more-current"><span class="tdc-more-folder">@fx</span><span class="tdc-more-name">/lib-barrels</span></span><span class="tdc-visually-hidden">All packages</span>',
    );
    const modules = html.slice(
      html.indexOf('<div class="tdc-bar-section tdc-modules">'),
      html.indexOf('</nav>', html.indexOf('tdc-modules')),
    );
    // The current module is open in the tree, and its entry point is the current tab.
    expect(modules).toContain(
      '<span class="tdc-more-folder">utils</span><span class="tdc-more-name">/range</span>',
    );
    expect(modules).toMatch(
      /<a href="index.html" aria-current="page" title="@fx\/lib-barrels\/utils\/range">/,
    );
    const root = file('1.0.0/en/api/@fx/lib-barrels/index.html');
    expect(root).toContain(
      // The toggle of a branch is beside its link, not around it (no nested controls).
      '<li class="tdc-branch"><a href="index.html" aria-current="page" title="@fx/lib-barrels">',
    );
  });

  it('lets a keyboard scroll the code blocks and open the branches of the module tree', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toContain('<pre class="tdc-signature" tabindex="0">');
    expect(html).toContain('<pre class="tdc-code" tabindex="0" data-language="ts">');
    // The code of a doc comment has colors, and it is still in the page as one text.
    expect(html).toMatch(/data-language="ts"><code>[^]*?<span class="tdc-keyword">/);
    // The module tree names the branch that its toggle opens.
    expect(html).toContain(
      '<details open><summary><span class="tdc-visually-hidden">Show what is under .</span></summary>',
    );
  });

  it('opens the sidebar as a drawer with no script', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toContain('<a class="tdc-menu" href="#tdc-nav" aria-label="Open the navigation">');
    expect(html).toContain('<nav class="tdc-sidebar" id="tdc-nav" aria-label="Symbols">');
  });
});

describe('the Javadoc pages of the pnpm fixture (M5.3)', () => {
  it('links the tree, deprecated and index pages from the header of every page', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toContain('<a href="../../../tree.html">');
    expect(html).toContain('<a href="../../../deprecated.html">');
    expect(html).toContain('<a href="../../../index-all.html">');
    expect(file('1.0.0/en/tree.html')).toContain('<a href="tree.html" aria-current="page">');
  });

  it('shows the hierarchy of a class and of an interface', () => {
    const queue = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(queue).toContain('<section id="hierarchy">');
    expect(queue).toContain(
      '<dt>Implements</dt><dd><a href="ICollection.html"><code>ICollection&lt;T&gt;</code></a></dd>',
    );
    const shape = file('1.0.0/en/api/@fx/lib-links/IShape.html');
    expect(shape).toMatch(
      /<dt>Implementing classes<\/dt><dd><ul class="tdc-inline-list">.*Circle.*Square/,
    );
  });

  it('writes the trees of each package', () => {
    const tree = file('1.0.0/en/tree.html');
    expect(tree).toContain('id="p-~40fx~2flib-barrels"');
    expect(tree).toContain('<h3 class="tdc-block-title">Interface hierarchy</h3>');
    expect(tree).toMatch(/Class hierarchy<\/h3><ul class="tdc-tree">.*PriorityQueue.*RingBuffer/);
  });

  it('lists the deprecated members with what to use instead', () => {
    const html = file('1.0.0/en/deprecated.html');
    expect(html).toContain('<code>PriorityQueue.peek</code>');
    expect(html).toContain(
      '<a href="api/@fx/lib-barrels/PriorityQueue.html#dequeue"><code>PriorityQueue.dequeue</code></a>',
    );
  });

  it('indexes every symbol and member from A to Z', () => {
    const html = file('1.0.0/en/index-all.html');
    expect(html).toContain('<li><a href="#letter-P">P</a></li>');
    expect(html).toContain('<code>PriorityQueue.peek</code>');
    expect(html).toContain('<code>limit</code>');
    expect(html).not.toContain('#heap');
    const letters = [...html.matchAll(/<section id="letter-([A-Za-z]+)">/g)].map(
      (match) => match[1],
    );
    expect(letters).toEqual(
      [...letters].sort((a, b) =>
        a === 'other' ? 1 : b === 'other' ? -1 : (a as string).localeCompare(b as string),
      ),
    );
  });

  it('writes a "Use" page for a used type, linked from its page', () => {
    const use = file('1.0.0/en/api/@fx/lib-links/~use/IShape.html');
    expect(use).toContain('<h2 class="tdc-section-title">Types that extend or implement it</h2>');
    expect(use).toContain('<a href="../Square.html">');
    expect(use).toContain('<a href="../Circle.html">');
    expect(file('1.0.0/en/api/@fx/lib-links/IShape.html')).toContain('<a href="~use/IShape.html">');
    const comparator = file('1.0.0/en/api/@fx/lib-barrels/~use/Comparator.html');
    expect(comparator).toContain('<h2 class="tdc-section-title">Parameters of this type</h2>');
  });

  it('writes the hover-card data of symbols and members, and points pages at it', () => {
    const script = file('1.0.0/data/cards/en.js');
    // The search worker loads the cards too, and a worker has no `window`.
    expect(script).toMatch(/^\(globalThis\.__TDC__ = /);
    const cards = JSON.parse(
      script
        .slice(script.indexOf('.cards = ') + '.cards = '.length)
        .trim()
        .replace(/;$/, ''),
    ) as Record<string, readonly string[]>;
    expect(cards['1.0.0/en/api/@fx/lib-barrels/ICollection.html']).toEqual([
      'interface',
      'ICollection<T>',
      '@fx/lib-barrels',
      'A group of values with a size.',
    ]);
    expect(cards['1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html#peek']?.[1]).toBe(
      'PriorityQueue.peek',
    );
    expect(Object.keys(cards).some((key) => key.includes('heap'))).toBe(false);
    expect(file('1.0.0/en/index.html')).toMatch(
      /data-cards="\.\.\/data\/cards\/en\.js\?v=[0-9a-f]{8}"/,
    );
  });
});

describe('the Appearance panel, header links, social links, news and the enhanced layer (M5.4)', () => {
  /**
   * @summary The fixture site with header links, social links and news.
   * @type {IGeneratedSite}
   */
  let extra: IGeneratedSite;

  beforeAll(() => {
    extra = generateSite(model, {
      version: '1.0.0',
      headerLinks: [
        { label: 'Store', href: 'https://example.com/store', description: 'Buy a license' },
        { label: 'Bad', href: 'javascript:alert(1)' },
      ],
      social: { repository: 'https://example.com/repo', feed: 'https://example.com/feed.xml' },
      news: {
        url: 'https://example.com/news.json',
        items: [
          {
            title: 'Core 4.2 <ships>',
            date: '2026-09-28',
            label: 'Release',
            url: 'https://example.com/4-2',
          },
          { title: 'A guide', date: '2026-09-19', label: 'Guide' },
        ],
      },
    });
  });

  /**
   * @summary Returns a file of the site with options, and fails the test when it is missing.
   * @param {string} path The path of the file.
   * @returns {string} The content.
   */
  function extraFile(path: string): string {
    const content = extra.files.get(path);
    expect(content, path).toBeDefined();
    return content as string;
  }

  it('has the Appearance panel, hidden until the base script shows it', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toContain(
      '<section class="tdc-appearance" aria-labelledby="tdc-appearance-title" hidden>',
    );
    expect(html.match(/data-option="accent"/g)?.length).toBe(6);
    for (const option of [
      'fontScale',
      'textStyle',
      'surfaces',
      'colorScheme',
      'glass',
      'contrast',
      'width',
    ]) {
      expect(html).toContain(`data-option="${option}"`);
    }
    expect(html).toContain('<label style="--tdc-swatch:#4a55ad" title="Periwinkle">');
    // Light, dark and system, and the tooltip of "System" is also the description of its button (Q-41).
    expect(
      [...html.matchAll(/value="(\w+)" data-option="colorScheme"/g)].map(([, name]) => name),
    ).toEqual(['light', 'dark', 'system']);
    expect(html).toMatch(
      /<label title="(Uses the light or dark colors of your device\.[^"]+Windows[^"]+)"><input [^>]*value="system" data-option="colorScheme" title="\1">System<\/label>/,
    );
    expect(html).toContain(
      '<a class="tdc-sheet-open" href="#tdc-rail" aria-label="Contents and appearance">',
    );
    expect(html).toContain('<aside class="tdc-rail" id="tdc-rail"');
  });

  it('writes the header links of the config, and refuses script links', () => {
    const html = extraFile('1.0.0/en/index.html');
    expect(html).toContain(
      '<a href="https://example.com/store" title="Buy a license" rel="noopener"><span class="tdc-icon tdc-i-external-link" aria-hidden="true"></span><span>Store</span></a>',
    );
    expect(html).toContain('<a href="#" rel="noopener">');
    expect(html).not.toContain('javascript:');
  });

  it('writes the social pill', () => {
    const html = extraFile('1.0.0/en/index.html');
    expect(html).toContain('<nav class="tdc-social" aria-label="Community">');
    expect(html).toContain('aria-label="Source repository"');
    expect(html).not.toContain('aria-label="Community chat"');
  });

  it('shows the news on the overview, package and symbol pages, escaped, with the feed for the enhanced layer', () => {
    const symbol = extraFile('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(symbol).toContain(
      '<section class="tdc-news" id="news" data-news-url="https://example.com/news.json" data-news-count="3">',
    );
    expect(symbol).toContain('<p class="tdc-news-meta">Release · Sep 28, 2026</p>');
    expect(symbol).toContain('<a href="https://example.com/4-2">Core 4.2 &lt;ships&gt;</a>');
    expect(symbol).toContain('<li><a href="#news">News</a></li>');
    expect(extraFile('1.0.0/en/index.html')).toContain('id="news"');
    expect(extraFile('1.0.0/en/api/@fx/lib-barrels/index.html')).toContain('id="news"');
    expect(extraFile('1.0.0/en/api/@fx/lib-barrels/collections/index.html')).not.toContain(
      'id="news"',
    );
    expect(file('1.0.0/en/index.html')).not.toContain('id="news"');
  });

  it('ships the enhanced layer and the WebKrnl modules with their licenses, and no type declarations', () => {
    for (const path of [
      '1.0.0/assets/js/enhanced.js',
      '1.0.0/assets/js/news.js',
      '1.0.0/assets/js/vendor/webkrnl/core/index.js',
      '1.0.0/assets/js/vendor/webkrnl/security/consent/index.js',
      '1.0.0/assets/js/vendor/webkrnl/state/settings/index.js',
      '1.0.0/assets/js/vendor/webkrnl/branding/design-system/index.js',
      '1.0.0/assets/js/vendor/webkrnl/core/LICENSE',
    ]) {
      expect(site.files.has(path), path).toBe(true);
    }
    expect(
      [...site.files.keys()].filter((path) => path.endsWith('.d.ts') || path.includes('/testing/')),
    ).toEqual([]);
  });
});

describe('the review fixes after M5.4', () => {
  it('sorts the symbols of each sidebar group from A to Z', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    const sidebar = html.slice(
      html.indexOf('<nav class="tdc-sidebar"'),
      html.indexOf('</nav>', html.indexOf('<nav class="tdc-sidebar"')),
    );
    for (const group of sidebar.matchAll(/<ul class="tdc-side-list">(.*?)<\/ul>/g)) {
      const names = [...(group[1] as string).matchAll(/<span>([^<]+)<\/span><\/a>/g)].map(
        (match) => match[1] as string,
      );
      expect(names).toEqual(
        [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })),
      );
    }
    expect(sidebar).toMatch(
      /<span>limit<\/span>.*<span>text\.padStart<\/span>.*<span>text\.words<\/span>/,
    );
  });

  it('puts member groups and module sections in open accordions', () => {
    const queue = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(queue).toContain(
      '<details class="tdc-members tdc-accordion" id="methods" open><summary><h2 class="tdc-section-title">',
    );
    const module = file('1.0.0/en/api/@fx/lib-barrels/index.html');
    expect(module).toContain(
      '<details class="tdc-accordion" id="classes" open><summary><h2 class="tdc-section-title">',
    );
    expect(module).toContain('<details class="tdc-accordion" id="entry-points" open>');
  });

  it('gives the pop-ups the glass surface, and opens the menu of a full-width bar toward the start', () => {
    const css = file('1.0.0/assets/css/site.css');
    expect(css).toContain(
      '.tdc-bar-section:only-child .tdc-more-menu {\n    inset-inline: auto 0;',
    );
    for (const menu of ['tdc-more-menu', 'tdc-version-menu']) {
      expect(css, menu).toMatch(
        new RegExp(
          `\\.${menu} \\{[^}]*background: var\\(--ds-glass-sheen\\), var\\(--ds-color-surface\\);[^}]*backdrop-filter: var\\(--tdc-glass\\);`,
        ),
      );
    }
    expect(css).toMatch(/--tdc-glass: blur\(var\(--ds-glass-blur\)\)\s+saturate\(/);
    expect(css).toContain('--ds-glass-saturate:180%');
  });
});

describe('the symbol search (M6)', () => {
  /**
   * @summary Reads the search index of the fixture site.
   * @returns {ISearchIndex} The index.
   */
  function searchIndex(): ISearchIndex {
    return loadSearch(site, '1.0.0/data/search/en.js').index;
  }

  it('indexes the packages, the modules, the site pages and every shown symbol and member', () => {
    const index = searchIndex();
    expect(index.prefix).toBe('1.0.0/en');
    const names = index.entries.map((entry) =>
      entry[1] === '' ? entry[0] : `${entry[1]}.${entry[0]}`,
    );
    expect(names).toContain('@fx/lib-barrels');
    expect(names).toContain('@fx/lib-barrels/collections');
    expect(names).toContain('Hierarchy');
    expect(names).toContain('PriorityQueue');
    expect(names).toContain('PriorityQueue.peek');
    expect(names.some((name) => name.includes('#heap'))).toBe(false);
    for (const entry of index.entries) {
      expect(site.files.has(`${index.prefix}/${index.pages[entry[3]]}`), entry[0]).toBe(true);
    }
  });

  it('has a search form in the header that works with no script, and a button for small screens', () => {
    const html = file('1.0.0/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(html).toMatch(
      /<form class="tdc-search" role="search" action="\.\.\/\.\.\/\.\.\/index-all\.html" method="get" data-search-index="\.\.\/\.\.\/\.\.\/\.\.\/data\/search\/en\.js\?v=[0-9a-f]{8}">/,
    );
    expect(html).toContain(
      '<label class="tdc-visually-hidden" for="tdc-search-input">Search symbols, packages and guides</label>',
    );
    expect(html).toContain(
      '<p class="tdc-visually-hidden" id="tdc-search-status" role="status"></p>',
    );
    expect(html).toContain(
      '<a class="tdc-search-open" href="../../../index-all.html" aria-label="Search">',
    );
    for (const path of ['1.0.0/assets/js/search-core.js', '1.0.0/assets/js/search-worker.js']) {
      expect(site.files.has(path), path).toBe(true);
    }
  });
});

describe('tsdocurator build', () => {
  it('writes the site, and refuses a folder that it did not make', async () => {
    const parent = mkdtempSync(join(tmpdir(), 'tsdocurator-build-'));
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
        // The fixture has a package that does not compile, and a link to a secret file.
        const lines = output.err().split('\n');
        expect(lines.filter((line) => line.startsWith('error: '))).toEqual([
          "error: packages/lib-broken/src/index.ts: Type 'string' is not assignable to type 'number'.",
          'error: docs/notes/LINKS.md: The link "../secrets/server.key" goes to a file that can hold secrets. tsdocurator does not copy it.',
        ]);
        expect(lines[2]).toMatch(/^Wrote \d+ files to /);
        // The packages of the fixture have their own versions, and the root is private. So no
        // version is right. The title comes from the root.
        expect(output.err()).toMatch(
          /warning: The packages have more than one version \(.*1\.2\.0, .*2\.0\.0.*\), so the site has the version "current"/,
        );
        const overview = readFileSync(join(out, 'current', 'en', 'index.html'), 'utf8');
        expect(overview).toContain('<title>Overview · fx-pnpm-workspace</title>');

        writeFileSync(join(parent, 'keep.txt'), 'x');
        expect(await run([...args.slice(0, 3), parent, ...args.slice(4)], capture())).toBe(1);
        expect(existsSync(join(parent, 'current'))).toBe(false);
      } finally {
        process.chdir(cwd);
      }
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  }, 180_000);
});
