/**
 * @fileoverview
 * @summary End-to-end tests of milestone M10.3: the landing page, and a site whose protected parts are only in the protected folder.
 * @author MathAid
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IDocModel } from '@tsdocurator/core/model';
import {
  generateSite,
  protection,
  publicModel,
  readVersions,
  type IPageRecord,
  type IRedirectRecord,
} from '@tsdocurator/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createModel, run } from '../src/index.ts';
import {
  TYPESCRIPT_FROM,
  capture,
  installedPnpmFixture,
  siteProblems,
  type ICapture,
  type IInstalledFixture,
} from './helpers.ts';
import { addProtectedParts, PROTECT, SECRETS, signInConfig } from './sign-in-site.ts';
import { textTree } from './versioned-site.ts';

/** The address of the content server in the config. */
const CONTENT = 'https://docs-content.example.com/';

/** The copy of the fixture, with the protected parts. */
let fixture: IInstalledFixture;

/** The folder of the sites. */
let place: string;

/** The output of the build. */
let built: ICapture;

/** The files of the public site, by path. */
let open: Map<string, string>;

/** The files of the protected folder, by path. */
let closed: Map<string, string>;

/**
 * @summary Builds the fixture with a config.
 * @param {string} name The name of the output folder.
 * @param {object} config The config.
 * @returns {Promise<ICapture>} The output of the command.
 */
async function build(name: string, config: object): Promise<ICapture> {
  const file = join(fixture.dir, `${name}.config.json`);
  writeFileSync(file, JSON.stringify(config));
  const output = capture();
  const code = await run(
    [
      'build',
      fixture.dir,
      '--config',
      file,
      '--out',
      join(place, name),
      '--workers',
      '0',
      '--typescript',
      join(TYPESCRIPT_FROM, 'node_modules', 'typescript'),
    ],
    output,
  );
  expect(code, output.err()).toBe(0);
  return output;
}

/**
 * @summary Returns the files that have a text.
 * @param {ReadonlyMap<string, string>} files The files.
 * @param {string} text The text.
 * @returns {string[]} The paths.
 */
function filesWith(files: ReadonlyMap<string, string>, text: string): string[] {
  return [...files].filter(([, content]) => content.includes(text)).map(([path]) => path);
}

beforeAll(async () => {
  fixture = installedPnpmFixture();
  place = mkdtempSync(join(tmpdir(), 'tdc-sign-in-'));
  addProtectedParts(fixture.dir);
  built = await build('docs', signInConfig(CONTENT));
  open = textTree(join(place, 'docs'));
  closed = textTree(join(place, 'docs-protected'));
}, 180_000);

afterAll(() => {
  fixture?.remove();
  rmSync(place, { recursive: true, force: true });
  // The folders have many files, and Windows needs more than the ten seconds of Vitest for them.
}, 60_000);

describe('the landing page', () => {
  it('shows the HTML file of the owner, with the addresses of the site', () => {
    const page = open.get('1.0.0/en/index.html') ?? '';
    expect(page).toContain('<h1>Fast queues</h1>');
    expect(page).toContain('src="../files/docs/images/logo.svg"');
    expect(page).toContain('class="start" href="resources/docs/GUIDE.html#install"');
    expect(page).toMatch(
      /see <a href="api\/[^"]*PriorityQueue\.html"><bdi>PriorityQueue<\/bdi><\/a>/,
    );
    expect(page).toContain('tdc-layout-wide');
    expect(page).toContain('id="packages"');
    expect(page.match(/<h1/g)).toHaveLength(1);
    expect(open.has('1.0.0/files/docs/images/logo.svg')).toBe(true);
  });

  it('shows the file of the language, and is not a resource', () => {
    expect(open.get('1.0.0/fr/index.html')).toContain('<h1>Des files rapides</h1>');
    expect(filesWith(open, 'landing.html')).toEqual([]);
  });
});

describe('a site with protected parts', () => {
  it('has no text of a protected part in the public folder', () => {
    for (const secret of SECRETS) {
      expect(filesWith(closed, secret), secret).not.toEqual([]);
      expect(filesWith(open, secret), secret).toEqual([]);
    }
    // The names are only in the paths of the pages, and in the redirects to them.
    const paths = [...open.keys()].filter((path) => !/^latest\/|\/vendor\//.test(path));
    const inside = paths.filter((path) =>
      /lib-flat|RingBuffer/.test((open.get(path) ?? '').replace(/ data-page="[^"]*"/, '')),
    );
    expect(
      inside.filter((path) => !/lib-flat|RingBuffer/.test(path)),
      'pages that name a protected part',
    ).toEqual([]);
  });

  it('has a page that asks for a sign-in in place of each protected page', () => {
    const page = open.get('1.0.0/en/resources/docs/internal/PLAN.html') ?? '';
    expect(page).toContain(' data-locked>');
    expect(page).toContain('<meta name="robots" content="noindex">');
    expect(page).toContain('<title>Sign in to read this page · Queues</title>');
    expect(closed.get('1.0.0/en/resources/docs/internal/PLAN.html')).toContain('Zanzibar');
    // A build of the whole model has the same pages, so each link of a reader works.
    const pages = (files: Map<string, string>): string[] =>
      [...files.keys()].filter((path) => /^1\.0\.0\/en\/.*\.html$/.test(path));
    expect(pages(closed).filter((path) => !open.has(path))).toEqual([]);
    expect(open.get('1.0.0/fr/resources/docs/internal/PLAN.html')).toContain('Connectez-vous');
  });

  it('marks the public pages that have more for a signed-in reader, and leaves the others', () => {
    expect(open.get('1.0.0/en/index.html')).toContain('<html data-has-more ');
    expect(closed.get('1.0.0/en/index.html')).toContain('@fx/lib-flat');
    expect(closed.get('1.0.0/en/index.html')).not.toContain('data-has-more');
    for (const [path, content] of closed) {
      if (path.endsWith('.html')) {
        expect(open.get(path), path).toMatch(/^<!doctype html>\n<html [^>]*data-(locked|has-more)/);
        expect(content).not.toMatch(/^<!doctype html>\n<html [^>]*data-(locked|has-more)/);
      }
    }
  });

  it('moves the addresses of the protected files to attributes that the script reads', () => {
    const plan = closed.get('1.0.0/en/resources/docs/internal/PLAN.html') ?? '';
    expect(plan).toContain('data-tdc-src="1.0.0/files/docs/internal/secret-map.svg"');
    expect(plan).toContain('data-tdc-href="1.0.0/files/docs/internal/budget.csv"');
    expect(closed.has('1.0.0/files/docs/internal/budget.csv')).toBe(true);
    expect(open.has('1.0.0/files/docs/internal/budget.csv')).toBe(false);
    const page = [...closed].find(([path]) => path.includes('lib-flat') && path.endsWith('.html'));
    expect(page?.[1]).toMatch(/<script data-tdc-src="1\.0\.0\/data\/nav\/[^"]*lib-flat\.js"/);
  });

  it('lists only the public pages in the public data, and every page in the other data', () => {
    const [record] = readVersions(join(place, 'docs'));
    const [whole] = readVersions(join(place, 'docs-protected'));
    expect(JSON.stringify(record?.pages)).not.toMatch(/PLAN|RingBuffer|lib-flat/);
    expect(JSON.stringify(whole?.pages)).toMatch(/PLAN/);
    expect(record?.build).toBe(whole?.build);
    // A link to the newest release leads to the page that asks for a sign-in.
    expect(open.has('latest/en/resources/docs/internal/PLAN.html')).toBe(true);
  });

  it('has the scripts of the sign-in, and says where the protected folder goes', () => {
    expect(open.get('1.0.0/data/sign-in.js')).toContain(CONTENT);
    expect(open.get('1.0.0/assets/js/sign-in-handlers.js')).toContain('restore');
    expect(open.has('1.0.0/assets/js/vendor/webkrnl/security/auth/index.js')).toBe(true);
    expect(built.err()).toMatch(/Give them only to the content server/);
    expect(built.err()).not.toMatch(/warning: signIn/);
  });

  it('with "**", has only pages that ask for a sign-in, and the guide', async () => {
    const config = signInConfig(CONTENT, ['**']);
    await build('all', { ...config, locales: undefined });
    const site = textTree(join(place, 'all'));
    const pages = [...site].filter(([path]) => /^1\.0\.0\/en\/.*\.html$/.test(path));
    expect(
      pages.filter(([, html]) => !html.includes(' data-locked>')).map(([path]) => path),
    ).toEqual(['1.0.0/en/guide/local-server.html']);
    for (const text of [...SECRETS, 'PriorityQueue<', 'Fast queues', 'Fixture workspace']) {
      expect(filesWith(site, text), text).toEqual([]);
    }
  }, 60_000);

  it('refuses a protected folder in the public folder', async () => {
    const config = signInConfig(CONTENT);
    const file = join(fixture.dir, 'bad.config.json');
    writeFileSync(
      file,
      JSON.stringify({ ...config, signIn: { ...config.signIn, out: join(place, 'bad/inside') } }),
    );
    const output = capture();
    const code = await run(
      ['build', fixture.dir, '--config', file, '--out', join(place, 'bad'), '--workers', '0'],
      output,
    );
    expect([code, existsSync(join(place, 'bad'))]).toEqual([2, false]);
    expect(output.err()).toMatch(/must not be one in the other/);
  }, 60_000);
});

describe('a framework project with protected parts', () => {
  /** The files of the project, by path. */
  let app: Map<string, string>;

  /** The files of the protected folder of the project, by path. */
  let hidden: Map<string, string>;

  /**
   * @summary Runs a command for the project.
   * @param {string} command `create-app` or `build`.
   * @param {object} config The config.
   * @param {readonly string[]} more More arguments.
   * @returns {Promise<readonly [code: number, err: string]>} The exit code, and the text on standard error.
   */
  const command = async (
    command: string,
    config: object,
    ...more: readonly string[]
  ): Promise<readonly [code: number, err: string]> => {
    const file = join(fixture.dir, 'app.config.json');
    writeFileSync(file, JSON.stringify(config));
    const output = capture();
    const typescript = join(TYPESCRIPT_FROM, 'node_modules', 'typescript');
    const code = await run(
      [
        ...[command, fixture.dir, '--config', file, '--app', join(place, 'app')],
        ...['--workers', '0', '--typescript', typescript, ...more],
      ],
      output,
    );
    return [code, output.err()];
  };

  /**
   * @summary Reads the record of a page.
   * @param {ReadonlyMap<string, string>} files The files of a folder of records.
   * @param {string} path The path of the page.
   * @returns {IPageRecord | IRedirectRecord | undefined} The record.
   */
  const recordOf = (
    files: ReadonlyMap<string, string>,
    path: string,
  ): IPageRecord | IRedirectRecord | undefined => {
    const text = files.get(`${path}.json`);
    return text === undefined ? undefined : (JSON.parse(text) as IPageRecord | IRedirectRecord);
  };

  beforeAll(async () => {
    const [code, err] = await command('create-app', signInConfig(CONTENT), '--framework', 'vue');
    expect(code, err).toBe(0);
    expect(err).toContain('app-protected. Give them only to the content server');
    app = textTree(join(place, 'app'));
    hidden = textTree(join(place, 'app-protected'));
  }, 60_000);

  it('has no text of a protected part in any file of the project (R-27)', () => {
    for (const secret of SECRETS) {
      expect(filesWith(hidden, secret), secret).not.toEqual([]);
      expect(filesWith(app, secret), secret).toEqual([]);
    }
  });

  it('has the same public and protected pages as the static site, as records', () => {
    const data = new Map(
      [...app]
        .filter(([path]) => path.startsWith('public/tsdocurator-data/'))
        .map(([path, text]) => [path.slice('public/tsdocurator-data/'.length), text]),
    );
    let count = 0;
    for (const [html, records] of [
      [open, data],
      [closed, hidden],
    ] as const) {
      for (const [path, text] of html) {
        if (!path.endsWith('.html')) {
          continue;
        }
        const record = recordOf(records, path);
        expect(record, path).toBeDefined();
        if (record === undefined || 'redirect' in record) {
          continue;
        }
        count += 1;
        const root = /^<!doctype html>\n<html ([^>]*)>/.exec(text)?.[1] ?? '';
        for (const mark of ['data-locked', 'data-has-more']) {
          expect([path, mark, mark in record.attributes]).toEqual([
            path,
            mark,
            root.split(' ').includes(mark),
          ]);
        }
        for (const part of [record.header, record.main, record.sidebar?.html ?? '']) {
          expect(text.includes(part), path).toBe(true);
        }
        expect(record.lockedScripts ?? [], path).toEqual(
          [...text.matchAll(/<script data-tdc-src="([^"]+)"/g)].map(([, script]) => script),
        );
      }
    }
    expect(count).toBeGreaterThan(80);
    expect([...hidden.keys()].filter((path) => path.endsWith('.html'))).toEqual([]);
    // Every other protected file is the same: the data, the images and the lists.
    for (const [path, text] of closed) {
      if (!/\.html$|\/version\.json$/.test(path)) {
        expect(hidden.get(path), path).toBe(text);
      }
    }
  });

  it('keeps the protected pages out of the project, and apart from the ones of a static site', async () => {
    const config = signInConfig(CONTENT);
    const inside = join(place, 'app/public/secret');
    const bad = await command('build', { ...config, signIn: { ...config.signIn, out: inside } });
    expect(bad).toEqual([2, expect.stringContaining('must not be one in the other')]);
    expect(existsSync(inside)).toBe(false);
    const other = join(place, 'docs-protected');
    const mixed = await command('build', { ...config, signIn: { ...config.signIn, out: other } });
    expect(mixed).toEqual([2, expect.stringContaining('protected pages of a static site')]);
    expect(textTree(other)).toEqual(closed);
  });
});

describe('publicModel', () => {
  let model: IDocModel;
  beforeAll(async () => {
    model = await createModel(fixture.dir, {
      workers: 0,
      typescript: 'typescript',
      typescriptFrom: TYPESCRIPT_FROM,
    });
  }, 180_000);

  it('returns the same site when no glob matches', () => {
    const filtered = publicModel(model, protection(['nothing/**']).covers);
    const files = (each: IDocModel): Array<[string, string]> => [
      ...generateSite(each, { version: '1.0.0' }).files,
    ];
    expect(files(filtered)).toEqual(files(model));
  });

  it('gives a site with no broken link', () => {
    const site = generateSite(model, {
      version: '1.0.0',
      signIn: { protect: PROTECT, content: CONTENT, handlers: '' },
    });
    const { broken } = siteProblems(site.files, site.copies);
    // The fixture has links to files that do not exist, for the tests of the diagnostics.
    expect(broken.filter((link) => !/missing|secret|outside/.test(JSON.stringify(link)))).toEqual(
      [],
    );
  });

  it('shows the README of the root when the config has no landing page', () => {
    const { files } = generateSite(model, { version: '1.0.0', title: 'Queues' });
    const page = files.get('1.0.0/en/index.html') ?? '';
    expect(page).toContain('>Fixture workspace</h1>');
    expect(page).toContain('src="../files/docs/images/logo.svg"');
    expect(page).toContain('href="resources/docs/CHANGELOG.html"');
    const plain = generateSite(model, { title: 'Queues', landing: { readme: false } });
    expect(plain.files.get('current/en/index.html')).toContain('>Queues</h1>');
    expect(readFileSync(join(fixture.dir, 'README.md'), 'utf8')).toContain('# Fixture workspace');
  });
});
