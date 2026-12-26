/**
 * @fileoverview
 * @summary Tests of resource discovery on the pnpm fixture: the sources, the layouts, the assets, the translations and the problems.
 * @author MathAid
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { discoverResources, documentHash, isSecretFile, resolveLocalLink } from '../src/index.ts';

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
    const { fr } =
      french.resources.find((resource) => resource.path === 'docs/GUIDE.md')?.translations ?? {};
    expect(fr).toMatchObject({
      path: 'docs/GUIDE.fr.md',
      title: 'Bien démarrer',
      bodyLine: 5,
      state: 'unknown',
    });
    expect(fr?.body).toContain('## Installer');
    // The links of the translation are read too, and the translation is complete.
    expect(french.references.some((each) => each.file === 'docs/GUIDE.fr.md')).toBe(true);
    expect(french.diagnostics.some((each) => each.file === 'docs/GUIDE.fr.md')).toBe(false);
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

describe('whole-file translations', () => {
  /**
   * @summary A temporary workspace with translations in good and bad states.
   * @type {string}
   */
  let root: string;

  /**
   * @summary The hash of the source of every translation in the workspace.
   * @type {string}
   */
  const hash = documentHash('Guide', '# Guide\n\n## One\n');

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'tsdocurator-translations-'));
    const files: Readonly<Record<string, string>> = {
      'README.md': '# Guide\n\n## One\n',
      'README.fr.md': `---\nsourceHash: "${hash}"\n---\n# Lisez-moi\n\n## Un\n\n![Écran](écran.png) [rien](rien.md)\n`,
      'écran.png': '',
      'docs/A.md': '# Guide\n\n## One\n',
      'docs/fr/A.md': '---\nsourceHash: "000000000000"\n---\n## Un\n',
      'docs/B.md': '# Guide\n\n## One\n',
      'docs/B.fr.md': '---\nsourceHash: 123456789012\n---\n# B\n\n## Un\n\n## Deux\n',
      'docs/fr/B.md': '# B\n\n## Un\n',
      'docs/C.fr.md': '# With no source\n',
      'docs/D.md': '# Guide\n\n## One\n',
      'docs/D.de.md': '# Not a locale of the site\n',
    };
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('finds both forms, for a README too, and tells if the source changed', () => {
    const found = discoverResources(root, { locales: ['fr'] });
    const states = found.resources.map((resource) => [
      resource.path,
      resource.translations['fr']?.path,
      resource.translations['fr']?.title,
      resource.translations['fr']?.state,
    ]);
    expect(states).toEqual([
      ['README.md', 'README.fr.md', 'Lisez-moi', 'current'],
      // A translation with no title has the title of its source.
      ['docs/A.md', 'docs/fr/A.md', 'Guide', 'outdated'],
      ['docs/B.md', 'docs/B.fr.md', 'B', 'unknown'],
      ['docs/C.fr.md', undefined, undefined, undefined],
      ['docs/D.de.md', undefined, undefined, undefined],
      ['docs/D.md', undefined, undefined, undefined],
    ]);
    expect(found.assets).toEqual(['écran.png']);
    expect(found.diagnostics.map((each) => `${each.code} ${each.file}`)).toEqual([
      'broken-link README.fr.md',
      'outdated-translation docs/fr/A.md',
      'duplicate-translation docs/B.fr.md',
      'source-hash docs/B.fr.md',
      'translation-headings docs/B.fr.md',
    ]);
    expect(found.diagnostics[1]?.message).toContain(`sourceHash: "${hash}"`);
  });

  it('leaves out the translations of `exclude`', () => {
    const found = discoverResources(root, { locales: ['fr'], exclude: ['docs/B.fr.md'] });
    const guide = found.resources.find((resource) => resource.path === 'docs/B.md');
    expect(guide?.translations['fr']?.path).toBe('docs/fr/B.md');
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

describe('a framework project of tsdocurator', () => {
  it('gives no documents, because it shows the docs', () => {
    const folder = mkdtempSync(join(tmpdir(), 'tsdocurator-app-resources-'));
    try {
      for (const path of [
        'docs/GUIDE.md',
        'docs/app/README.md',
        'docs/app/.tsdocurator/app.json',
      ]) {
        mkdirSync(dirname(join(folder, path)), { recursive: true });
        writeFileSync(join(folder, path), '# Guide\n');
      }
      expect(discoverResources(folder, {}).resources.map((resource) => resource.path)).toEqual([
        'docs/GUIDE.md',
      ]);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe('the landing page', () => {
  let folder: string;
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), 'tsdocurator-landing-'));
    mkdirSync(join(folder, 'docs'));
    writeFileSync(
      join(folder, 'docs', 'home.html'),
      '<h1>Home</h1><img src="logo.svg" alt=""><a href=".env">x</a>',
    );
    writeFileSync(join(folder, 'docs', 'home.fr.html'), '<h1>Accueil</h1>');
    writeFileSync(join(folder, 'docs', 'home.md'), '---\ntitle: Home\n---\n# Home\n');
    writeFileSync(join(folder, 'docs', 'logo.svg'), '<svg/>');
    writeFileSync(join(folder, 'docs', '.env'), 'TOKEN=1');
  });
  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('is an HTML file with its translations and its images, and never a secret file', () => {
    const { landing, assets, diagnostics } = discoverResources(folder, {
      landing: 'docs/home.html',
      locales: ['fr'],
    });
    expect(landing).toMatchObject({ path: 'docs/home.html', format: 'html' });
    expect(Object.values(landing?.translations ?? {})).toMatchObject([
      { path: 'docs/home.fr.html', body: '<h1>Accueil</h1>' },
    ]);
    expect(assets).toEqual(['docs/logo.svg']);
    expect(diagnostics.map(({ code }) => code)).toEqual(['secret-file']);
  });

  it('is a Markdown file with no front matter in its body, and not a resource too', () => {
    const { landing, resources } = discoverResources(folder, { landing: 'docs/home.md' });
    expect(landing).toMatchObject({ format: 'markdown', body: '# Home\n' });
    expect(resources).toEqual([]);
  });

  it('that is not there is an error', () => {
    const { landing, diagnostics } = discoverResources(folder, { landing: 'docs/no.html' });
    expect(landing).toBeUndefined();
    expect(diagnostics).toMatchObject([{ code: 'missing-landing', severity: 'error' }]);
  });
});
