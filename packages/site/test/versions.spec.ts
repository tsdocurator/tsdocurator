/**
 * @fileoverview
 * @summary Tests of the versions: their order, their kinds, their folders, the match of a page in another version, and the redirects.
 * @author MathAid
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';

import { describe, expect, it } from 'vitest';

import {
  compareVersions,
  latestFiles,
  latestOf,
  movedFiles,
  movedPages,
  nearestPage,
  packPages,
  pagePaths,
  readVersions,
  redirectHtml,
  versionFolder,
  versionKind,
  versionList,
  type IVersionRecord,
} from '../src/versions/index.ts';

/**
 * @summary Makes the record of a version.
 * @param {string} version The version.
 * @param {readonly string[]} [pages] The pages.
 * @param {Partial<IVersionRecord>} [more] More fields.
 * @returns {IVersionRecord} The record.
 */
function record(
  version: string,
  pages: readonly string[] = ['index.html'],
  more: Partial<IVersionRecord> = {},
): IVersionRecord {
  return {
    format: 1,
    folder: version,
    version,
    kind: versionKind(version),
    date: '2026-01-01',
    locales: ['en'],
    build: '00000000',
    pages: packPages(pages),
    moved: {},
    ...more,
  };
}

describe('the order of versions', () => {
  it('is the order of Semantic Versioning', () => {
    // The example of section 11 of semver.org, and numbers of two digits.
    const order = [
      '1.0.0-alpha',
      '1.0.0-alpha.1',
      '1.0.0-alpha.beta',
      '1.0.0-beta',
      '1.0.0-beta.2',
      '1.0.0-beta.11',
      '1.0.0-rc.1',
      '1.0.0',
      '1.9.0',
      '1.10.0',
      '2.0.0',
    ];
    expect([...order].reverse().sort(compareVersions)).toEqual(order);
    expect([...order].sort((a, b) => compareVersions(b, a))).toEqual([...order].reverse());
  });

  it('ignores the build, the letter v and a missing number', () => {
    expect(compareVersions('1.2.0+a', '1.2.0+b')).toBe(0);
    expect(compareVersions('v1.2.0', '1.2.0')).toBe(0);
    expect(compareVersions('1.2', '1.2.0')).toBe(0);
  });

  it('puts a text that is not a version before every version', () => {
    expect(['1.0.0', 'main', '0.1.0-rc.1'].sort(compareVersions)).toEqual([
      'main',
      '0.1.0-rc.1',
      '1.0.0',
    ]);
  });
});

describe('the kind of a version', () => {
  it.each([
    ['1.0.0', 'release'],
    ['v2', 'release'],
    ['2026.12', 'release'],
    ['1.0.0+build.5', 'release'],
    ['1.0.0-rc.1', 'prerelease'],
    ['0.1.0-canary-20261225', 'prerelease'],
    ['main', 'channel'],
    ['current', 'channel'],
  ])('%s is a %s', (version, kind) => {
    expect(versionKind(version)).toBe(kind);
  });
});

describe('the folder of a version', () => {
  it.each(['1.0.0', '2.0.0-beta.1', '1.0.0+build.5', 'canary', 'release_2'])(
    'can be %s',
    (name) => {
      expect(versionFolder(name)).toBe(name);
    },
  );

  it.each([
    '',
    '.',
    '..',
    '../up',
    'a/b',
    'a\\b',
    '.hidden',
    '1.0.',
    'a b',
    'con',
    'nul.txt',
    'latest',
    'Latest',
    'index.html',
    'versions.html',
    'versions.fr.html',
    'é',
    'x'.repeat(101),
  ])('cannot be "%s"', (name) => {
    expect(() => versionFolder(name)).toThrow(RangeError);
  });
});

describe('the newest version', () => {
  it('is the highest release, not the last build', () => {
    const records = [
      record('2.0.0', undefined, { date: '2026-03-01' }),
      // A fix for the old line, built later.
      record('1.4.7', undefined, { date: '2026-06-01' }),
      record('3.0.0-beta.1', undefined, { date: '2026-07-01' }),
    ];
    expect(latestOf(records)?.folder).toBe('2.0.0');
    const list = versionList(records);
    expect(list.aliases).toEqual({ latest: '2.0.0' });
    expect(list.versions.map((entry) => entry.folder)).toEqual(['3.0.0-beta.1', '2.0.0', '1.4.7']);
  });

  it('is a prerelease when there is no release, and else the channel with the last date', () => {
    const canary = record('0.9.0', undefined, {
      folder: 'canary',
      kind: 'channel',
      date: '2026-09-01',
    });
    const next = record('1.0.0', undefined, {
      folder: 'next',
      kind: 'channel',
      date: '2026-08-01',
    });
    expect(latestOf([canary, record('0.1.0-rc.2'), record('0.1.0-rc.10')])?.folder).toBe(
      '0.1.0-rc.10',
    );
    expect(latestOf([next, canary])?.folder).toBe('canary');
    expect(latestOf([])).toBeUndefined();
  });

  it('has a list with no pages, because every page loads the list', () => {
    const [entry] = versionList([record('1.0.0')]).versions;
    expect(Object.keys(entry ?? {})).toEqual([
      'folder',
      'version',
      'kind',
      'date',
      'locales',
      'build',
    ]);
  });
});

describe('the match of a page in another version', () => {
  /** The pages of the other version. */
  const pages = packPages([
    'index.html',
    'tree.html',
    'resources.html',
    'resources/docs/GUIDE.html',
    'api/@x/core/index.html',
    'api/@x/core/Queue.html',
    'api/@x/core/~use/Queue.html',
    'api/@x/core/Options.html',
    'api/@x/state/index.html',
    'api/@x/state/Store.html',
    'api/@x/state/Options.html',
    'api/@x/security/consent/index.html',
    'api/@x/security/consent/Consent.html',
  ]);

  it.each([
    ['the same page', 'api/@x/core/Queue.html', 'api/@x/core/Queue.html'],
    ['a page of the root', 'tree.html', 'tree.html'],
    ['the "Use" page', 'api/@x/core/~use/Queue.html', 'api/@x/core/~use/Queue.html'],
    [
      'the symbol of a missing "Use" page',
      'api/@x/state/~use/Store.html',
      'api/@x/state/Store.html',
    ],
    ['a symbol that moved to another package', 'api/@x/core/Store.html', 'api/@x/state/Store.html'],
    [
      'the "Use" page of a symbol that moved',
      'api/@x/core/~use/Consent.html',
      'api/@x/security/consent/Consent.html',
    ],
    ['the nearest of two symbols', 'api/@x/core/sub/Options.html', 'api/@x/core/Options.html'],
    ['the folder, when two are as near', 'api/@x/other/Options.html', 'index.html'],
    ['a module that moved', 'api/@x/core/consent/index.html', 'api/@x/security/consent/index.html'],
    ['the module of a symbol that is gone', 'api/@x/core/Gone.html', 'api/@x/core/index.html'],
    [
      'the module above a module that is gone',
      'api/@x/core/a/b/Gone.html',
      'api/@x/core/index.html',
    ],
    ['the list of the documents', 'resources/docs/OLD.html', 'resources.html'],
    ['the overview', 'deprecated.html', 'index.html'],
    ['the overview for a package that is gone', 'api/@y/z/index.html', 'index.html'],
  ])('finds %s', (_name, from, to) => {
    expect(nearestPage(pages, from)).toBe(to);
  });

  it('does not take a name of the prototype for a folder', () => {
    expect(nearestPage(pages, 'constructor/toString.html')).toBe('index.html');
  });

  it('packs pages and lists them again', () => {
    const paths = ['a/b/X.html', 'a/index.html', 'index.html'];
    expect(pagePaths(packPages(paths)).sort()).toEqual(paths);
  });
});

describe('the redirects', () => {
  it('leave out a page whose name differs only by its case', () => {
    const before = record('1.0.0', ['index.html', 'api/x/Foo.html', 'api/x/Bar.html'], {
      moved: packPages(['api/x/Old.html']),
    });
    const moved = movedPages(before, packPages(['index.html', 'api/x/foo.html']));
    expect(pagePaths(moved)).toEqual(['api/x/Bar.html', 'api/x/Old.html']);
    expect(movedPages(undefined, {})).toEqual({});
  });

  it('go to the page in the same folder and language, with the page that the reader wanted', () => {
    const files = movedFiles(
      record('canary', ['index.html', 'api/b/Queue.html'], {
        locales: ['en', 'fr'],
        moved: packPages(['api/a/Queue.html']),
      }),
    );
    expect([...files.keys()]).toEqual(['canary/en/api/a/Queue.html', 'canary/fr/api/a/Queue.html']);
    expect(files.get('canary/fr/api/a/Queue.html')).toContain(
      '<a href="../b/Queue.html?was=api%2Fa%2FQueue.html">',
    );
  });

  it('of `latest` have every page of every version, in every language', () => {
    const files = latestFiles([
      record('1.0.0', ['index.html', 'api/a/Gone.html'], { locales: ['en', 'ar'] }),
      record('2.0.0', ['index.html', 'api/a/index.html'], { locales: ['en', 'fr'] }),
      record('3.0.0-beta.1', ['index.html', 'api/new/index.html']),
    ]);
    expect([...files.keys()].sort()).toEqual(
      [
        'latest/index.html',
        ...['en', 'fr', 'ar'].flatMap((locale) =>
          ['index', 'api/a/index', 'api/a/Gone', 'api/new/index'].map(
            (page) => `latest/${locale}/${page}.html`,
          ),
        ),
      ].sort(),
    );
    expect(files.get('latest/fr/api/a/Gone.html')).toContain(
      '<a href="../../../../2.0.0/fr/api/a/index.html?was=api%2Fa%2FGone.html"',
    );
    // The newest release has no Arabic pages, so the address goes to its source language.
    expect(files.get('latest/ar/index.html')).toContain('<a href="../../2.0.0/en/index.html"');
  });

  it('keep the section only when the page is the same, and write no markup from a path', () => {
    const addressOf = (html: string, hash: string): string => {
      const [, script = ''] = /<script>([^]*?)<\/script>/.exec(html) ?? [];
      const [, href = ''] = /<a href="([^"]*)"/.exec(html) ?? [];
      const { search } = new URL(href, 'https://docs.test');
      let address = '';
      runInNewContext(script, {
        document: { querySelector: () => ({ href, search }) },
        location: { hash, replace: (to: string) => void (address = to) },
      });
      return address;
    };
    expect(addressOf(redirectHtml('a.html', 'b.html'), '#peek')).toBe('b.html#peek');
    expect(addressOf(redirectHtml('a.html', 'b.html', 'c.html'), '#peek')).toBe(
      'b.html?was=c.html',
    );
    expect(redirectHtml('a.html', '</script><b>.html')).not.toContain('</script><b>');
  });

  it.each(['script', 'style'])(
    'have the same %s on each page, so a security policy needs one hash',
    (tag) => {
      const partOf = (html: string): string | undefined =>
        new RegExp(`<${tag}>[^]*</${tag}>`).exec(html)?.[0];
      const part = partOf(redirectHtml('a.html', 'b.html'));
      expect(part).toBeDefined();
      expect(partOf(redirectHtml('x/a.html', 'y/b.html', 'c.html'))).toBe(part);
    },
  );
});

describe('the versions of an output folder', () => {
  it('are the folders with a record that can be read', () => {
    const root = mkdtempSync(join(tmpdir(), 'tsdocurator-versions-'));
    const write = (path: string, text: string): void => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    };
    try {
      write('1.0.0/data/version.json', JSON.stringify(record('1.0.0')));
      write('renamed/data/version.json', JSON.stringify(record('2.0.0')));
      write('broken/data/version.json', '{');
      write('future/data/version.json', JSON.stringify({ ...record('9.0.0'), format: 2 }));
      write('no-locale/data/version.json', JSON.stringify({ ...record('8.0.0'), locales: [] }));
      write('latest/data/version.json', JSON.stringify(record('7.0.0')));
      write('photos/a.txt', '');
      write('versions.json', '{}');
      const bad: ReadonlyArray<readonly [name: string, fields: object]> = [
        ['date', { date: 'yesterday' }],
        ['day', { date: '2026-13-45' }],
        ['locale', { locales: ['../en'] }],
        ['no-pages', { pages: null }],
        ['names', { pages: { api: 'index' } }],
        ['up', { pages: { '../1.0.0/en': ['index'] } }],
        ['up-name', { moved: { api: ['../../../index'] } }],
        ['drive', { pages: { 'C:/x': ['a'] } }],
      ];
      for (const [name, fields] of bad) {
        write(`bad-${name}/data/version.json`, JSON.stringify({ ...record('6.0.0'), ...fields }));
      }
      const warnings: string[] = [];
      expect(
        readVersions(root, (message) => warnings.push(message)).map((each) => [
          each.folder,
          each.version,
        ]),
      ).toEqual([
        ['1.0.0', '1.0.0'],
        ['renamed', '2.0.0'],
      ]);
      const named = warnings.map((message) => /"([^"]+)"/.exec(message)?.[1]).sort();
      expect(named).toEqual(
        ['broken', 'future', 'no-locale', ...bad.map(([name]) => `bad-${name}`)].sort(),
      );
      expect(readVersions(join(root, 'none'))).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
