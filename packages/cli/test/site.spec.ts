/**
 * @fileoverview
 * @summary End-to-end tests of milestone M5.1: the static site of the pnpm fixture and the `build` command.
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
