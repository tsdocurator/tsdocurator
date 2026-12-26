/**
 * @fileoverview
 * @summary Tests of resource discovery on the pnpm fixture: the sources, the layouts, the assets, the translations and the problems.
 * @author MathAid
 */

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { discoverResources, isSecretFile, resolveLocalLink } from '../src/index.ts';

/**
 * @summary The pnpm fixture. Discovery reads files only, so it needs no install.
 * @type {string}
 */
const FIXTURE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'fixtures',
  'pnpm-workspace',
);

/**
 * @summary The projects of the fixture that have a README.
 * @type {Array<{ name: string; dir: string }>}
 */
const PROJECTS = [
  { name: 'fx-pnpm-workspace', dir: '' },
  { name: '@fx/lib-barrels', dir: 'packages/lib-barrels' },
  { name: '@fx/lib-flat', dir: 'packages/lib-flat' },
];

describe('discoverResources', () => {
  const found = discoverResources(FIXTURE, { projects: PROJECTS });
  const byPath = new Map(found.resources.map((resource) => [resource.path, resource]));

  it('finds the READMEs, the docs folder and the files they link to, in path order', () => {
    expect(found.resources.map((resource) => [resource.path, resource.origin])).toEqual([
      ['README.md', 'readme'],
      ['docs/CHANGELOG.md', 'folder'],
      ['docs/GUIDE.fr.md', 'folder'],
      ['docs/GUIDE.md', 'folder'],
      ['docs/ROADMAP.md', 'folder'],
      ['docs/notes/LINKS.md', 'folder'],
      ['packages/lib-barrels/README.md', 'readme'],
    ]);
  });

  it('reads the title and the layout from front matter, the first heading or the file name', () => {
    expect(byPath.get('docs/GUIDE.md')).toMatchObject({
      title: 'Getting started',
      type: 'tutorial',
      meta: { title: 'Getting started', type: 'tutorial' },
      bodyLine: 5,
    });
    expect(byPath.get('docs/CHANGELOG.md')).toMatchObject({
      title: 'Changelog',
      type: 'changelog',
    });
    expect(byPath.get('docs/ROADMAP.md')?.type).toBe('roadmap');
    expect(byPath.get('docs/notes/LINKS.md')).toMatchObject({
      title: 'Links and tables',
      type: 'document',
    });
  });

  it('gives each file the deepest project whose folder has it', () => {
    expect(byPath.get('packages/lib-barrels/README.md')?.project).toBe('@fx/lib-barrels');
    expect(byPath.get('docs/GUIDE.md')?.project).toBe('fx-pnpm-workspace');
  });

  it('copies embedded files, and never secrets, source code or missing files', () => {
    expect(found.assets).toEqual(['docs/images/logo.svg']);
  });

  it('reports broken links, links out of the workspace and secret files', () => {
    expect(
      found.diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.file, diagnostic.line]),
    ).toEqual([
      ['broken-link', 'docs/notes/LINKS.md', 11],
      ['secret-file', 'docs/notes/LINKS.md', 11],
      ['outside-workspace', 'docs/notes/LINKS.md', 11],
    ]);
    expect(found.diagnostics.every((diagnostic) => diagnostic.source === 'resource')).toBe(true);
  });

  it('keeps the translation of a whole file out of the list, beside its source', () => {
    const french = discoverResources(FIXTURE, { projects: PROJECTS, locales: ['fr'] });
    expect(french.resources.some((resource) => resource.path === 'docs/GUIDE.fr.md')).toBe(false);
    expect(
      french.resources.find((resource) => resource.path === 'docs/GUIDE.md')?.translations,
    ).toEqual({
      fr: 'docs/GUIDE.fr.md',
    });
  });

  it('takes other folders, no READMEs, and globs to leave out', () => {
    const only = discoverResources(FIXTURE, {
      folders: ['docs/notes', 'nowhere'],
      readme: false,
      exclude: ['docs/notes/**'],
    });
    expect(only.resources).toEqual([]);
    expect(only.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['missing-folder']);
    const notes = discoverResources(FIXTURE, { folders: ['docs/notes'], readme: false });
    // LINKS.md links to nothing that exists, so it is the only resource.
    expect(notes.resources.map((resource) => resource.path)).toEqual(['docs/notes/LINKS.md']);
  });
});

describe('isSecretFile and resolveLocalLink', () => {
  it('knows the files that can hold secrets', () => {
    for (const path of [
      '.env',
      'app/.env.local',
      'a/server.key',
      'cert.pem',
      'id_ed25519.pub',
      '.npmrc',
    ]) {
      expect(isSecretFile(path), path).toBe(true);
    }
    for (const path of ['docs/logo.png', 'environment.md', 'keys.ts']) {
      expect(isSecretFile(path), path).toBe(false);
    }
  });

  it('resolves local addresses against the document, and ignores the rest', () => {
    expect(resolveLocalLink('docs/GUIDE.md', '../README.md#install')).toBe('README.md');
    expect(resolveLocalLink('docs/GUIDE.md', '/packages/a/README.md')).toBe('packages/a/README.md');
    expect(resolveLocalLink('docs/GUIDE.md', 'my%20file.md?x=1')).toBe('docs/my file.md');
    expect(resolveLocalLink('docs/GUIDE.md', '../../out.md')).toBe('..');
    expect(resolveLocalLink('docs/GUIDE.md', 'https://example.com')).toBeUndefined();
    expect(resolveLocalLink('docs/GUIDE.md', 'mailto:a@example.com')).toBeUndefined();
    expect(resolveLocalLink('docs/GUIDE.md', '#install')).toBeUndefined();
  });
});
