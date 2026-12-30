/**
 * @fileoverview
 * @summary Tests of the past releases: the file in the output folder, the notes from GitHub, and the pages of the root.
 * @author MathAid
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { notesHtml } from '../src/release-pages/index.ts';
import {
  readReleases,
  RELEASES_FILE,
  releasesJson,
  sortReleases,
  type IRelease,
} from '../src/releases/index.ts';
import { refreshRoot } from '../src/root-files/index.ts';
import { versionFolder, versionKind, type IVersionRecord } from '../src/versions/index.ts';

/**
 * @summary Makes a release.
 * @param {string} version The version.
 * @param {Partial<IRelease>} [more] More fields.
 * @returns {IRelease} The release.
 */
function release(version: string, more: Partial<IRelease> = {}): IRelease {
  return { version, kind: versionKind(version), ...more };
}

/**
 * @summary The record of a version with docs, in English and French.
 * @type {IVersionRecord}
 */
const RECORD: IVersionRecord = {
  format: 1,
  folder: '1.1.0',
  version: '1.1.0',
  kind: 'release',
  date: '2026-02-01',
  locales: ['en', 'fr'],
  build: '12345678',
  pages: { '': ['index'] },
  moved: {},
};

/**
 * @summary Reads the releases of a folder with a text in the file.
 * @param {string} text The text of `releases.json`.
 * @returns {{ readonly releases: IRelease[], readonly warnings: string[] }} The releases and the warnings.
 */
function readText(text: string): {
  /** The releases. */
  readonly releases: IRelease[];
  /** The warnings. */
  readonly warnings: string[];
} {
  const folder = mkdtempSync(join(tmpdir(), 'tsdocurator-releases-'));
  try {
    writeFileSync(join(folder, RELEASES_FILE), text);
    const warnings: string[] = [];
    return { releases: readReleases(folder, (message) => warnings.push(message)), warnings };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe('releases.json', () => {
  const releases = [
    release('1.0.0', { date: '2026-01-01', npm: { tags: [], deprecated: 'Use 1.1.' } }),
    release('1.10.0', {
      npm: { tags: ['latest'], url: 'https://www.npmjs.com/package/a/v/1.10.0' },
    }),
    release('1.9.0', { github: { url: 'https://github.com/x/lib/releases/1', notes: 'New.' } }),
  ];

  it('has the newest release first, and no field that is not a part of it', () => {
    const found = { ...release('2.0.0'), commit: 'a1b2c3d', sources: ['git'] };
    expect(JSON.parse(releasesJson([...releases, found]))).toEqual({
      format: 1,
      releases: [{ version: '2.0.0', kind: 'release' }, releases[1], releases[2], releases[0]],
    });
  });

  it('gives the same releases to the next build', () => {
    expect(readText(releasesJson(releases))).toEqual({
      releases: sortReleases(releases),
      warnings: [],
    });
  });

  it('leaves out a release that would break the page, and says so', () => {
    const bad = [
      { version: '../up', kind: 'release' },
      { version: '1.0.0', kind: 'release', date: 'soon' },
      { version: '1.0.0', kind: 'release', github: { url: 'javascript:alert(1)' } },
      { version: '1.0.0', kind: 'release', npm: { tags: 'latest' } },
      null,
    ];
    const read = readText(JSON.stringify({ format: 1, releases: [releases[0], ...bad] }));
    expect(read.releases).toEqual([releases[0]]);
    expect(read.warnings.join()).toContain('5 releases');
  });

  it('is no error when it cannot be read', () => {
    expect(readText('{').warnings.join()).toContain(RELEASES_FILE);
    expect(readText('{ "format": 2 }')).toMatchObject({ releases: [] });
    expect(readReleases('no-such-folder')).toEqual([]);
  });

  it('is not the name of a version folder', () => {
    expect(() => versionFolder('releases.json')).toThrow(RangeError);
    expect(versionFolder('releases')).toBe('releases');
  });
});

describe('the notes of a release', () => {
  it('start at the heading level under the release, and keep their own levels', () => {
    const html = notesHtml('## Fixes\n\n### Queue\n\nIt ends.', {});
    expect(html).toMatch(/<h3[^>]*>Fixes<\/h3>/);
    expect(html).toMatch(/<h4[^>]*>Queue<\/h4>/);
    expect(notesHtml('# One\n\n## Two', {})).toMatch(/<h3[^>]*>One<\/h3>.*<h4[^>]*>Two<\/h4>/s);
  });

  it('show HTML as text, except the images and the comments of GitHub', () => {
    const html = notesHtml(
      '<!-- Release notes generated -->\n\n<script>run()</script>\n\n<img src="https://x.test/a.png">Done <b onclick="run()">now</b>.',
      {},
    );
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toMatch(/<(?:script|img|b)\b|<!--/);
    expect(html).toContain('Done');
  });

  it('send no request, and link only to web addresses', () => {
    const html = notesHtml(
      '![Chart](https://x.test/a.png) [site](https://x.test/) [file](docs/a.md) [bad](javascript:run())',
      {},
    );
    expect(html).not.toContain('<img');
    expect(html).toContain('Chart');
    expect([...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1])).toEqual([
      'https://x.test/',
    ]);
  });
});

describe('the root of a site with releases', () => {
  const releases = [
    release('1.1.0', {
      date: '2026-02-01',
      npm: { tags: ['latest'], url: 'https://www.npmjs.com/package/a/v/1.1.0' },
      github: { url: 'https://github.com/x/lib/releases/2', notes: '## New\n\nA queue.' },
    }),
    release('1.0.0', { npm: { tags: [], deprecated: 'Use <1.1>.' } }),
  ];
  const files = refreshRoot({ title: 'Lib', versions: [RECORD], releases });

  it('has the page in every language, and a link to it from the list of the versions', () => {
    for (const path of ['releases.html', 'releases.en.html', 'releases.fr.html']) {
      expect(files.has(path), path).toBe(true);
    }
    expect(files.get('versions.fr.html')).toContain('href="releases.fr.html"');
    expect(files.get('releases.fr.html')).toContain('href="versions.fr.html"');
    expect(files.get('releases.fr.html')).toContain('<html lang="fr"');
  });

  it('links a release with docs, and shows the state on npm and the notes', () => {
    const [newest = '', older = ''] = (files.get('releases.en.html') ?? '')
      .split('<section')
      .slice(1);
    expect(newest).toContain('<a href="1.1.0/en/index.html"><bdi>1.1.0</bdi></a>');
    expect(newest).toContain('>latest</span>');
    expect(newest).toContain('datetime="2026-02-01"');
    expect(newest).toMatch(/<h3[^>]*>New<\/h3>/);
    expect(older).not.toContain('/index.html');
    expect(older).toContain('data-callout="deprecated"');
    expect(older).toContain('Use &lt;1.1&gt;.');
    // The notes stay in the language of the project.
    expect(files.get('releases.fr.html')).toMatch(/<p lang="en"[^>]*>A queue\.<\/p>/);
  });

  it('links the fonts only for a version of an earlier tsdocurator, whose styles do not have them', () => {
    expect(files.get('versions.en.html')).toContain('family=Instrument+Serif');
    const own = refreshRoot({ versions: [{ ...RECORD, hasFonts: true }] });
    expect(own.get('versions.en.html')).not.toContain('fonts.googleapis.com');
    const none = refreshRoot({ versions: [RECORD], theme: { fonts: false } });
    expect(none.get('versions.en.html')).not.toContain('fonts.googleapis.com');
  });

  it('has no page and no link when the site knows no release', () => {
    const plain = refreshRoot({ versions: [RECORD] });
    expect([...plain.keys()].filter((path) => path.startsWith('releases'))).toEqual([]);
    expect(plain.get('versions.html')).not.toContain('releases');
    expect([...plain.keys()].at(-1)).toBe('versions.json');
  });
});
