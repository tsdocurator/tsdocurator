/**
 * @fileoverview
 * @summary End-to-end tests of milestone M8.1: the resources of the pnpm fixture in the model, their pages, their links, the search index and the build.
 * @author MathAid
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { IDocModel } from '@altjsdoc/core/model';
import { generateSite, type IGeneratedSite, type ISearchIndex } from '@altjsdoc/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createModel, run } from '../src/index.ts';
import {
  TYPESCRIPT_FROM,
  capture,
  installedPnpmFixture,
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
 * @summary The linked model of the fixture, with its resources.
 * @type {IDocModel}
 */
let model: IDocModel;

/**
 * @summary The site of the fixture, with version `1.0.0`.
 * @type {IGeneratedSite}
 */
let site: IGeneratedSite;

/**
 * @summary Returns a file of the site.
 * @param {string} path The path in the output folder.
 * @returns {string} The content.
 */
function file(path: string): string {
  const content = site.files.get(path);
  expect(content, path).toBeDefined();
  return content as string;
}

beforeAll(async () => {
  fixture = installedPnpmFixture();
  model = await createModel(fixture.dir, {
    workers: 0,
    typescript: 'typescript',
    typescriptFrom: TYPESCRIPT_FROM,
  });
  site = generateSite(model, { version: '1.0.0', title: 'Fixture' });
}, 180_000);

afterAll(() => fixture?.remove());

describe('the resources in the model', () => {
  it('has the resources, the assets and their problems, and matches the schema', () => {
    expect(model.resources?.map((resource) => resource.path)).toEqual([
      'README.md',
      'docs/CHANGELOG.md',
      'docs/GUIDE.fr.md',
      'docs/GUIDE.md',
      'docs/ROADMAP.md',
      'docs/notes/LINKS.md',
      'packages/lib-barrels/README.md',
    ]);
    expect(model.assets).toEqual(['docs/images/logo.svg']);
    const problems = model.diagnostics
      .filter((diagnostic) => diagnostic.source === 'resource')
      .map((diagnostic) => `${diagnostic.code} ${diagnostic.file}:${diagnostic.line}`);
    expect(problems).toEqual([
      'broken-link docs/notes/LINKS.md:11',
      'secret-file docs/notes/LINKS.md:11',
      'outside-workspace docs/notes/LINKS.md:11',
      'unresolved-link docs/notes/LINKS.md:13',
    ]);
    expect(schemaErrors(JSON.parse(JSON.stringify(model)))).toEqual([]);
  });

  it('resolves {@link} tags by import path, by name, and by the name that an entry point exports', () => {
    // No unresolved link in the README of the root or of lib-barrels, and none in the guide.
    const unresolved = model.diagnostics.filter(
      (diagnostic) => diagnostic.code === 'unresolved-link' && diagnostic.source === 'resource',
    );
    expect(unresolved.map((diagnostic) => diagnostic.file)).toEqual(['docs/notes/LINKS.md']);
  });
});

describe('the resource pages', () => {
  const page = (path: string): string => file(`1.0.0/en/resources/${path}`);

  it('has one page for each resource and the list of all, with no broken link', () => {
    for (const resource of model.resources ?? []) {
      expect(
        site.files.has(`1.0.0/en/resources/${resource.path.replace(/\.md$/, '.html')}`),
        resource.path,
      ).toBe(true);
    }
    const all = new Map(site.files);
    for (const path of site.copies.keys()) {
      all.set(path, '');
    }
    const broken = siteProblems(all).broken.filter((link) => link.includes('/resources'));
    expect(broken).toEqual([]);
    const list = file('1.0.0/en/resources.html');
    expect(list).toContain('<a href="resources/docs/GUIDE.html">Getting started</a>');
    expect(list).toContain('<code>docs/notes</code>');
  });

  it('links to resources, anchors, copied images, module pages and symbol pages', () => {
    const readme = page('README.html');
    expect(readme).toContain('<a href="docs/GUIDE.html#install">guide</a>');
    expect(readme).toContain(
      '<img src="../../assets/docs/images/logo.svg" alt="Logo" loading="lazy">',
    );
    expect(readme).toMatch(
      /<a href="\.\.\/api\/@fx\/lib-barrels\/index\.html"><code>index\.ts<\/code><\/a>/,
    );
    expect(readme).toMatch(
      /<a href="\.\.\/api\/@fx\/lib-barrels\/PriorityQueue\.html">PriorityQueue<\/a>/,
    );
    expect(site.copies.get('1.0.0/assets/docs/images/logo.svg')).toBe('docs/images/logo.svg');
    expect(page('packages/lib-barrels/README.html')).toMatch(
      /<a href="[^"]*\/limit\.html"><code>The limit function<\/code><\/a>/,
    );
    const notes = page('docs/notes/LINKS.html');
    // The site has no page for a missing file, a secret or a file out of the workspace, so
    // those links are text, as an unresolved reference is.
    expect(notes).toContain(
      'A <span class="ajd-unlinked">missing page</span>, a <span class="ajd-unlinked">secret</span>',
    );
    expect(notes).not.toContain('server.key');
    expect(notes).toContain('See <span class="ajd-unlinked">NoSuchSymbol</span>.');
    expect(notes).toContain('<img src="../../../../assets/docs/images/logo.svg" alt="The logo">');
  });

  it('shows the parts of each layout', () => {
    const guide = page('docs/GUIDE.html');
    expect(guide).toContain('<p class="ajd-kind">Tutorial</p>');
    expect(guide).toContain('<h1 class="ajd-heading-text">Getting started</h1>');
    expect(guide).toMatch(
      /<nav class="ajd-steps-list" aria-label="Steps">.*<ol><li><a href="#install">Install<\/a><\/li><li><a href="#use-a-queue">Use a queue<\/a>/s,
    );
    expect(guide).toContain('<div class="ajd-document ajd-steps">');
    const changelog = page('docs/CHANGELOG.html');
    expect(changelog).toMatch(/<nav class="ajd-versions"[^>]*>.*<a href="#100">1\.0\.0<\/a>/s);
    const roadmap = page('docs/ROADMAP.html');
    expect(roadmap).toContain('<span class="ajd-status" data-state="done">done</span>');
    expect(roadmap).toContain('<span class="ajd-status" data-state="active">in progress</span>');
    expect(roadmap).toContain('<span class="ajd-status" data-state="planned">planned</span>');
    expect(roadmap).toContain('<div class="ajd-document ajd-timeline">');
    expect(page('docs/notes/LINKS.html')).toContain('<div class="ajd-document">');
  });

  it('puts the documents in the sidebar, the headings in the rail, and a link in the header', () => {
    const guide = page('docs/GUIDE.html');
    expect(guide).toMatch(
      /<ul class="ajd-side-list ajd-side-docs">.*aria-current="page"><span[^>]*><\/span><span>Getting started<\/span>/s,
    );
    expect(guide).toMatch(
      /<ul class="ajd-toc"><li><a href="#install">Install<\/a><ul class="ajd-toc-plain"><\/ul>|<ul class="ajd-toc"><li><a href="#install">Install<\/a><\/li>/,
    );
    expect(guide).toMatch(/<a href="\.\.\/\.\.\/resources\.html" aria-current="true">/);
    expect(file('1.0.0/en/index.html')).toMatch(
      /<a href="resources\.html"><span[^>]*><\/span><span>Docs<\/span><\/a>/,
    );
  });

  it('finds resources by title and their sections by heading', () => {
    const script = file('1.0.0/data/search/en.js');
    const index = JSON.parse(
      script
        .slice(script.indexOf('.search = ') + '.search = '.length)
        .trim()
        .replace(/;$/, ''),
    ) as ISearchIndex;
    const rows = index.entries.map((entry) => [
      entry[0],
      entry[1],
      index.kinds[entry[2]],
      index.pages[entry[3]],
      entry[4],
    ]);
    expect(rows).toContainEqual([
      'Getting started',
      '',
      'resource',
      'resources/docs/GUIDE.html',
      '',
    ]);
    expect(rows).toContainEqual([
      'Use a queue',
      'Getting started',
      'section',
      'resources/docs/GUIDE.html',
      'use-a-queue',
    ]);
    expect(rows).toContainEqual(['Documents', '', 'page', 'resources.html', '']);
  });
});

describe('altjsdoc build', () => {
  it('copies the assets of the resources', async () => {
    const out = join(fixture.dir, '..', 'site-resources');
    const cwd = process.cwd();
    process.chdir(TYPESCRIPT_FROM);
    try {
      const output = capture();
      expect(
        await run(
          ['build', fixture.dir, '--out', out, '--workers', '0', '--typescript', 'typescript'],
          output,
        ),
      ).toBe(0);
    } finally {
      process.chdir(cwd);
    }
    const logo = join(out, '0.0.0', 'assets', 'docs', 'images', 'logo.svg');
    expect(existsSync(logo)).toBe(true);
    expect(readFileSync(logo, 'utf8')).toContain('<svg');
    expect(existsSync(join(out, '0.0.0', 'assets', 'docs', 'secrets', 'server.key'))).toBe(false);
  }, 180_000);
});
