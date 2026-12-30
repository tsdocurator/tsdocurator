/**
 * @fileoverview
 * @summary Tests of a site with more than one version: two versions of the fixture and a channel, built one after the other (`versioned-site.ts`).
 * @author MathAid
 */

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

import { readVersions, type IVersionList } from '@tsdocurator/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { run } from '../src/index.ts';
import { capture, siteProblems, TYPESCRIPT_FROM } from './helpers.ts';
import { buildVersionedSite, folderHash, textTree, type IVersionedSite } from './versioned-site.ts';

/**
 * @summary The built site.
 * @type {IVersionedSite}
 */
let site: IVersionedSite;

/**
 * @summary The output folder.
 * @type {string}
 */
let out: string;

/**
 * @summary Reads a file of the output folder.
 * @param {string} path The path.
 * @returns {string} The text.
 */
function read(path: string): string {
  return readFileSync(join(out, path), 'utf8');
}

beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), 'tsdocurator-out-'));
  site = await buildVersionedSite(out);
}, 180_000);

afterAll(() => {
  site?.fixture.remove();
  rmSync(out, { recursive: true, force: true });
});

describe('a site with more than one version', () => {
  it('lists the versions, the newest first, and the newest release', () => {
    const list = JSON.parse(read('versions.json')) as IVersionList;
    expect(list.format).toBe(1);
    expect(list.aliases).toEqual({ latest: '1.1.0' });
    expect(
      list.versions.map(({ folder, version, kind, date, locales }) => [
        folder,
        version,
        kind,
        date,
        locales,
      ]),
    ).toEqual([
      ['1.1.0', '1.1.0', 'release', '2026-02-15', ['en', 'fr']],
      ['canary', '1.1.0-dev', 'channel', '2026-02-10', ['en']],
      ['1.0.0', '1.0.0', 'release', '2026-01-15', ['en', 'fr', 'ar']],
    ]);
  });

  it('has the same list as a classic script, for pages from disk', () => {
    const sandbox: {
      /** The data of the script. */
      readonly __TDC__?: {
        /** The list. */
        readonly versions: unknown;
      };
    } = {};
    runInNewContext(read('versions.js'), sandbox);
    expect(JSON.parse(JSON.stringify(sandbox.__TDC__?.versions))).toEqual(
      JSON.parse(read('versions.json')),
    );
  });

  it('changes nothing in an old version', () => {
    expect(site.after).toBe(site.before);
  });

  it('has everything that a version needs in its folder', () => {
    const files = textTree(join(out, '1.0.0'));
    for (const [path, html] of files) {
      if (!path.endsWith('.html')) {
        continue;
      }
      const depth = path.split('/').length - 1;
      for (const [, href = ''] of html.matchAll(/(?:src|href)="((?:\.\.\/)*[^":#]*)"/g)) {
        // The list of the versions is the only thing outside.
        if ((href.match(/\.\.\//g)?.length ?? 0) > depth) {
          expect(href, path).toMatch(/^(?:\.\.\/)+versions\.(?:en|fr|ar)\.html$/);
        }
      }
    }
  });

  it('has no broken link, also from an old version, the redirects and the lists', () => {
    expect(siteProblems(textTree(out)).broken).toEqual([]);
  });

  it('opens the newest release from the root, in the language of the reader', () => {
    const root = read('index.html');
    expect(root).toContain('url=1.1.0/en/index.html');
    expect(root).toContain('"fr":"1.1.0/fr/index.html"');
    // The page has the style that hides its list while the browser waits (B-020).
    const [style = ''] = /<style>[^]*<\/style>/.exec(read('latest/index.html')) ?? [];
    expect(style).toContain('visibility:hidden');
    expect(root).toContain(style);
  });

  it('writes the list as a page in every language that any version has', () => {
    for (const locale of ['en', 'fr', 'ar']) {
      const html = read(`versions.${locale}.html`);
      expect(html).toContain(`<html lang="${locale}"`);
      expect(html).toContain('<bdi>canary (1.1.0-dev)</bdi>');
    }
    expect(read('versions.html')).toBe(read('versions.en.html'));
    // The newest release has no Arabic pages.
    expect(read('versions.ar.html')).toContain('<a href="1.1.0/en/index.html"><bdi>1.1.0</bdi>');
    expect(read('versions.ar.html')).toContain('<a href="1.0.0/ar/index.html"><bdi>1.0.0</bdi>');
  });

  it('leads each address of `latest` to the newest release, also when a page moved or is gone', () => {
    const queue = read('latest/en/api/@fx/lib-barrels/PriorityQueue.html');
    expect(queue).toContain(
      '<a href="../../../../../1.1.0/en/api/@fx/lib-barrels/PriorityQueue.html">',
    );
    expect(read('latest/en/api/@fx/lib-barrels/limit.html')).toContain(
      '1.1.0/en/api/@fx/lib-flat/math/limit.html?was=api%2F%40fx%2Flib-barrels%2Flimit.html',
    );
    expect(read('latest/fr/api/@fx/lib-barrels/RingBuffer.html')).toContain(
      '1.1.0/fr/api/@fx/lib-barrels/index.html?was=api%2F%40fx%2Flib-barrels%2FRingBuffer.html',
    );
  });

  it('writes a redirect in a channel for a page that the new build does not have', () => {
    expect(read('canary/en/api/@fx/lib-barrels/limit.html')).toContain(
      '<a href="../lib-flat/math/limit.html?was=',
    );
    const record = readVersions(out).find((each) => each.folder === 'canary');
    expect(record?.moved['api/@fx/lib-barrels']).toEqual(['RingBuffer', 'limit']);
    expect(record?.pages['api/@fx/lib-barrels']).not.toContain('limit');
  });

  it('has the address of the build in the data files, so a browser never mixes two builds', () => {
    const builds = readVersions(out).map((each) => each.build);
    expect(new Set(builds).size).toBe(builds.length);
    expect(read('1.0.0/en/index.html')).toContain(
      `data/i18n/en.js?v=${readVersions(out).find((each) => each.folder === '1.0.0')?.build}"`,
    );
  });

  it('writes the filter of the names by their @since version, the newest first', () => {
    const html = read('1.1.0/en/index-all.html');
    const options = [...html.matchAll(/<option value="(\d)">([^<]+)</g)].map((each) =>
      each.slice(1),
    );
    expect(html).toContain('<p class="tdc-since" hidden>');
    expect(options).toEqual([
      ['0', 'Any version'],
      ['3', '2.1.0'],
      ['2', '1.1.0'],
      ['1', '1.0.0'],
    ]);
    expect(html).toMatch(/<dt data-since="2"><a href="api\/@fx\/lib-flat\/math\/limit\.html">/);
    // A member with no tag has the version of its class.
    expect(html).toMatch(
      /<dt data-since="1"><a href="api\/@fx\/lib-barrels\/PriorityQueue\.html#peek">/,
    );
    expect(read('1.1.0/en/index.html')).not.toContain('tdc-since');
  });
});

describe('tsdocurator build with versions', () => {
  it('replaces the folder of a channel, keeps the others, and takes the date of the code', async () => {
    const before = process.env['SOURCE_DATE_EPOCH'];
    const cwd = process.cwd();
    process.env['SOURCE_DATE_EPOCH'] = '1780000000';
    process.chdir(TYPESCRIPT_FROM);
    try {
      const output = capture();
      const args = ['build', site.fixture.dir, '--out', out, '--workers', '0'];
      expect(
        await run(
          [...args, '--typescript', 'typescript', '--channel', 'canary', '--version-name', '1.2.0'],
          output,
        ),
      ).toBe(0);
      const list = JSON.parse(read('versions.json')) as IVersionList;
      expect(list.versions.map(({ folder, version, date }) => [folder, version, date])).toEqual([
        ['canary', '1.2.0', '2026-05-28'],
        ['1.1.0', '1.1.0', '2026-02-15'],
        ['1.0.0', '1.0.0', '2026-01-15'],
      ]);
      expect(folderHash(join(out, '1.0.0'))).toBe(site.before);
      // The redirects of the earlier builds of the channel stay.
      expect(read('canary/en/api/@fx/lib-barrels/limit.html')).toContain('location.replace');
    } finally {
      process.chdir(cwd);
      if (before === undefined) {
        delete process.env['SOURCE_DATE_EPOCH'];
      } else {
        process.env['SOURCE_DATE_EPOCH'] = before;
      }
    }
  }, 60_000);

  it('refuses a version that cannot be a folder, before it reads the code', async () => {
    for (const name of ['../up', 'latest']) {
      const output = capture();
      expect(await run(['build', site.fixture.dir, '--version-name', name], output)).toBe(2);
      expect(output.err()).toContain(`"${name}"`);
    }
  });
});
