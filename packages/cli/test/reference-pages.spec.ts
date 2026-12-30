/**
 * @fileoverview
 * @summary Tests of the parts that the pages of TypeDoc or Javadoc also have: the comment of
 * each overload, the inherited members, the links to the source, the logo and the favicon.
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { run } from '../src/index.ts';
import { capture, siteProblems, TYPESCRIPT_FROM } from './helpers.ts';
import { textTree } from './versioned-site.ts';

/**
 * @summary The code of the package.
 * @type {string}
 */
const CODE = `/**
 * @fileoverview
 * @summary A small store.
 * @description It holds values, see {@link Store}.
 * @example
 * Count the values
 * \`\`\`ts
 * new NamedStore().count; // 0
 * \`\`\`
 * @throws {StoreError} When the disk is full.
 * @note One store for each page.
 * @deprecated Use the large store.
 * @since 1.1.0
 * @beta
 * @see {@link IStoreOptions}
 * @version 3
 * @license MIT
 * @copyright 2026 The team
 * @author The team
 */

import { helper } from './helper.ts';
export { VERSION } from './helper.ts';

/**
 * Returns the size of a text.
 * @param text The text.
 * @returns The number of letters.
 * @example
 * Letters
 * \`\`\`ts
 * size('ab'); // 2
 * size('a'); // 1
 * \`\`\`
 */
export function size(text: string): number;
/**
 * Returns the size of a list.
 * @deprecated Use the length of the list.
 * @template T The type of the items.
 * @param list The list.
 * @returns The number of items.
 * @throws {RangeError} When the list is too long.
 * @example
 * Items
 * \`\`\`ts
 * size([1, 2]); // 2
 * \`\`\`
 */
export function size<T>(list: readonly T[]): number;
export function size(other: number): number;
export function size(value: string | number | readonly unknown[]): number {
  return typeof value === 'number' ? value : value.length;
}

/** The first store. */
export abstract class Store {
  /** Makes a store of a kind. */
  static make(): void {}
  /** The number of values. */
  count = 0;
  /** Reads a value. */
  read(): number {
    return this.secret;
  }
  /** Writes a value. */
  write(): void {}
  private secret = 1;
  /**
   * Checks the store.
   * @internal
   */
  check(): number {
    return helper();
  }
}

/**
 * A key of the package.
 * @internal
 */
export const STORE_KEY = 'store';

/** A store with a name. */
export class NamedStore extends Store {
  /** The name. */
  name = '';
  /** Reads a value with a name. */
  override read(): number {
    return 2;
  }
}

/** A store on a disk. */
export class DiskStore extends NamedStore {
  /** Closes the store. */
  close(): void {}
}

/** Controls a store. */
export interface IStoreControl {
  /** What a caller can do. */
  readonly commands: {
    /**
     * Opens a store.
     * @param name The name of the store.
     */
    open(name: string): Store;
  };
}

/**
 * The options of a store.
 * @summary Options.
 */
export interface IStoreOptions {
  /**
   * The largest number of values.
   * @default \`100\` (no limit for a disk)
   * @rateLimit 10 changes in a second, see {@link Store}.
   * @rateLimit 1 on a phone.
   * @todo Read it from the disk.
   * @privateRemarks A secret of the team.
   * @author Somebody
   * @version 2.1
   */
  readonly limit?: number;
  /**
   * The size of a page.
   * @defaultValue {5} items
   * @returns {number}
   */
  readonly page?: number;
  /**
   * The place of a store.
   * @default { disk: 'a', "x-y": 1 }
   */
  readonly place?: object;
  /**
   * The names.
   * @default {}
   */
  readonly names?: object;
}

/** The limits of a store. */
export const LIMITS = Object.freeze({
  /** The most values. */
  values: 100,
  /** The waits before a retry. */
  waits: {
    /** The first wait. */
    first: 5,
  },
});

/** @type {number} The size of a disk. */
export const DISK = 7;

/** An error of a store. */
export class StoreError extends Error {}
`;

/**
 * @summary The workspace.
 * @type {string}
 */
let dir: string;

/**
 * @summary The hash of the commit of the workspace.
 * @type {string}
 */
let commit: string;

/**
 * @summary Runs git in the workspace, with no config of the user.
 * @param {readonly string[]} args The arguments.
 * @returns {string} The output.
 */
function git(...args: readonly string[]): string {
  const config = [
    '-c',
    'user.name=fx',
    '-c',
    'user.email=fx@example.com',
    '-c',
    'commit.gpgsign=false',
  ];
  const { status, stdout, stderr } = spawnSync('git', [...config, ...args], {
    cwd: dir,
    encoding: 'utf8',
  });
  expect(status, stderr).toBe(0);
  return stdout.trim();
}

/**
 * @summary Builds a site of the workspace.
 * @param {string} name The name of the output folder.
 * @param {object} config The config.
 * @param {readonly string[]} [args] More arguments.
 * @returns {Promise<{ code: number, err: string }>} The exit code, and the text on standard error.
 */
async function build(
  name: string,
  config: object,
  ...args: readonly string[]
): Promise<{
  /** The exit code. */
  readonly code: number;
  /** The text on standard error. */
  readonly err: string;
}> {
  const output = capture();
  const path = join(dir, `${name}.config.json`);
  writeFileSync(path, JSON.stringify(config));
  const code = await run(
    [
      ...['build', dir, '--config', path, '--out', join(dir, name), '--workers', '0'],
      ...['--typescript', join(TYPESCRIPT_FROM, 'node_modules', 'typescript'), ...args],
    ],
    output,
  );
  return { code, err: output.err() };
}

/**
 * @summary Reads a file of a site.
 * @param {string} path The path, from the workspace.
 * @returns {string} The text.
 */
const read = (path: string): string => readFileSync(join(dir, path), 'utf8');

/**
 * @summary Returns the text of HTML.
 * @param {string} html The HTML.
 * @returns {string} The text.
 */
const textOf = (html: string): string => html.replace(/<[^>]+>/g, '');

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'tsdocurator-pages-'));
  const files: Readonly<Record<string, string>> = {
    'package.json': JSON.stringify({
      name: '@fx/store',
      version: '1.0.0',
      exports: './src/a#b.ts',
    }),
    'tsconfig.json': JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'nodenext',
        strict: true,
        noEmit: true,
        allowImportingTsExtensions: true,
        types: [],
      },
      include: ['src'],
    }),
    'tsdoc.json': JSON.stringify({
      tagDefinitions: [{ tagName: '@rateLimit', syntaxKind: 'block', allowMultiple: true }],
    }),
    'src/a#b.ts': CODE,
    'src/helper.ts':
      '/** Helps the store. */\nexport const helper = (): number => 1;\n/** The version. */\nexport const VERSION = 1;\n',
    'brand/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 32"/>',
    'brand/night.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 33"/>',
    'brand/icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"/>',
  };
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  git('init', '-q');
  git('add', '.');
  git('commit', '-q', '-m', 'The store');
  commit = git('rev-parse', 'HEAD');
  const { code, err } = await build('site', {
    title: 'Store',
    locales: { targets: ['fr'] },
    site: {
      logo: { file: 'brand/logo.svg', dark: 'brand/night.svg' },
      favicon: { file: 'brand/icon.svg', dark: 'brand/night.svg' },
      source: 'https://git.example/fx/blob/{commit}/{file}#L{line}',
    },
  });
  expect(code, err).toBe(0);
}, 120_000);

afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

describe('the page of an overloaded function', () => {
  it('has the whole comment of each overload, and the signature of one with no comment (B-009)', () => {
    const page = read('site/1.0.0/en/api/@fx/store/size.html');
    const [, first = '', second = '', third = ''] = page.split('<div class="tdc-overload">');
    expect(textOf(first)).toContain('The number of letters.');
    expect(textOf(first)).toContain("size('ab'); // 2\nsize('a'); // 1\n");
    expect(first).not.toContain('data-callout="deprecated"');
    for (const text of [
      'Returns the size of a list.',
      'Use the length of the list.',
      'The type of the items.',
      'The number of items.',
      'RangeError',
      'When the list is too long.',
      'size([1, 2]); // 2',
    ]) {
      expect(textOf(second)).toContain(text);
      expect(textOf(first)).not.toContain(text);
    }
    expect(textOf(third)).toContain('size(other: number): number');
  });
});

describe('the tags of a comment', () => {
  it('show the default value, the tags of the project, and a summary beside a body (B-010)', () => {
    const page = read('site/1.0.0/en/api/@fx/store/IStoreOptions.html');
    const text = textOf(page.replace(/<h4[^>]*>/g, '|').replace(/<\/h4>|<li>/g, ':'));
    expect(text).toContain('|Default::100 (no limit for a disk)');
    expect(text).toContain('|Rate limit::10 changes in a second, see Store.:1 on a phone.');
    expect(text).toContain('|Todo::Read it from the disk.');
    expect(page).toContain('href="Store.html"');
    expect(text).toContain('Options.');
    expect(text).toContain('The options of a store.');
  });

  it('show a default value in braces, and the version and the author at the end', () => {
    const page = read('site/1.0.0/en/api/@fx/store/IStoreOptions.html');
    const text = textOf(page.replace(/<h4[^>]*>/g, '|').replace(/<\/h4>|<li>/g, ':'));
    expect(text).toContain('|Default::5 items');
    expect(text).toContain('|Default::{ disk: &#39;a&#39;, &quot;x-y&quot;: 1 }');
    expect(text).toContain('|Default::{}');
    expect(text).toContain('|Version::2.1|Author::Somebody');
    // The signature shows the type, so a tag with only a type gives no empty list.
    expect(text).not.toContain('|Returns');
    expect(read('site/1.0.0/fr/api/@fx/store/IStoreOptions.html')).toContain('Auteur');
  });

  it('do not show what is not for the reader', () => {
    const page = read('site/1.0.0/en/api/@fx/store/IStoreOptions.html');
    expect(page).not.toContain('secret of the team');
  });

  it('are on the page of a module, from the comment of its file', () => {
    const page = read('site/1.0.0/en/api/@fx/store/index.html');
    const [, overview = ''] = /<section id="overview">(.*?)<\/section>/s.exec(page) ?? [];
    const text = textOf(overview.replace(/<h4[^>]*>/g, '|').replace(/<\/h4>|<li>/g, ':'));
    expect(text).toContain('A small store.');
    expect(text).toContain('Count the values');
    expect(text).toContain('new NamedStore().count; // 0');
    expect(text).toContain('|Throws::StoreError When the disk is full.');
    expect(text).toContain('|Notes::One store for each page.');
    expect(text).toContain('|See also::IStoreOptions');
    expect(text).toContain('|Version::3|License::MIT|Copyright::2026 The team|Author::The team');
    expect(overview).toContain('href="IStoreOptions.html"');
    expect(overview).toMatch(/data-callout="deprecated".*Use the large store/s);
    const [, header = ''] = /<header class="tdc-module-header">(.*?)<\/header>/s.exec(page) ?? [];
    expect([...header.matchAll(/data-badge="([^"]+)"/g)].map((match) => match[1])).toEqual([
      'deprecated',
      'beta',
      'since',
    ]);
    expect(textOf(header)).toContain('since 1.1.0');
  });

  it('after a type give the text of a constant', () => {
    expect(textOf(read('site/1.0.0/en/api/@fx/store/DISK.html'))).toContain('The size of a disk.');
  });
});

describe('the page of a constant object', () => {
  it('has a section for each key, with its comment, its anchor and its search entry', () => {
    const page = read('site/1.0.0/en/api/@fx/store/LIMITS.html');
    for (const text of ['The limits of a store.', 'The most values.', 'The first wait.']) {
      expect(textOf(page)).toContain(text);
    }
    expect(page).toContain('id=".values"');
    expect(page).toContain('id=".waits.first"');
    expect(read('site/1.0.0/data/search/en.js')).toContain('"LIMITS.waits"');
  });

  it('is in the group of the variables, and not in the one of the types', () => {
    const page = read('site/1.0.0/en/api/@fx/store/index.html');
    const [, variables = ''] = /<details[^>]*id="variables"(.*?)<\/details>/s.exec(page) ?? [];
    expect(variables).toContain('<code>LIMITS</code>');
    expect(page).not.toContain('id="type-aliases"');
    const sidebar = read('site/1.0.0/en/api/@fx/store/LIMITS.html');
    expect(sidebar).toMatch(/<span>Variables<\/span><\/h2>(?:(?!<\/ul>).)*<span>LIMITS<\/span>/s);
  });
});

describe('the page of a class', () => {
  it('lists the members of its bases, and not the ones that it declares again', () => {
    const page = read('site/1.0.0/en/api/@fx/store/DiskStore.html');
    const [, section = ''] = /<section id="inherited">(.*?)<\/section>/s.exec(page) ?? [];
    expect(
      [...section.matchAll(/<a href="([^"]+)"><span[^>]*><\/span><code>/g)].map(
        (match) => match[1],
      ),
    ).toEqual([
      'NamedStore.html#name',
      'NamedStore.html#read',
      'Store.html#check',
      'Store.html#count',
      'Store.html#.make',
      'Store.html#write',
    ]);
    expect(textOf(section)).toMatch(/From NamedStore.*From Store/s);
    expect(section).not.toContain('secret');
    expect(page).toContain('href="#inherited"');
    // JavaScript declares the members of Error, so there is no page to link to.
    expect(read('site/1.0.0/en/api/@fx/store/StoreError.html')).not.toContain('id="inherited"');
    expect(read('site/1.0.0/fr/api/@fx/store/DiskStore.html')).toContain('Membres hérités');
  });
});

describe('an object type in a member', () => {
  it('has its members on the page, each with its comment, its anchor and its search entry (B-011)', () => {
    const page = read('site/1.0.0/en/api/@fx/store/IStoreControl.html');
    const text = textOf(page);
    expect(text).toContain('What a caller can do.');
    expect(text).toContain('Opens a store.');
    expect(text).toContain('The name of the store.');
    expect(text).not.toContain('/**');
    expect(page).toContain('id="commands#open"');
    expect(read('site/1.0.0/data/search/en.js')).toContain('"IStoreControl.commands"');
  });
});

describe('visibility', () => {
  it('shows every symbol by default, and only what a user can import with "public"', async () => {
    const { code, err } = await build('public', { visibility: 'public' });
    expect(code, err).toBe(0);
    const pagesOf = (site: string): string[] =>
      [...textTree(join(dir, site, '1.0.0/en/api')).keys()]
        .filter((path) => !path.includes('/class-use/') && !path.endsWith('.use.html'))
        .map((path) => path.replace('@fx/store/', ''));
    const [every, shown] = [pagesOf('site'), pagesOf('public')];
    const internal = every.filter((path) => !shown.includes(path));
    expect(internal.sort()).toEqual([
      'STORE_KEY.html',
      'src/helper.ts/helper.html',
      'src/helper.ts/index.html',
    ]);
    expect(shown).toContain('DiskStore.html');
    expect(read('site/1.0.0/en/api/@fx/store/Store.html')).toContain('id="check"');
    const files = textTree(join(dir, 'public'));
    expect(files.get('1.0.0/en/api/@fx/store/Store.html')).not.toContain('id="check"');
    expect(files.get('1.0.0/data/search/en.js')).not.toMatch(/STORE_KEY|helper|"check"/);
    expect(files.get('1.0.0/data/cards/en.js')).not.toMatch(/STORE_KEY|helper|check/);
    expect(siteProblems(files).broken).toEqual([]);
  });
});

describe('site.source', () => {
  it('links each symbol and member to its line at the commit of the build', () => {
    const page = read('site/1.0.0/en/api/@fx/store/NamedStore.html');
    const lineOf = (text: string): number => CODE.slice(0, CODE.indexOf(text)).split('\n').length;
    const address = `https://git.example/fx/blob/${commit}/src/a%23b.ts#L`;
    expect(page).toContain(
      `<a href="${address}${lineOf('export class NamedStore')}" rel="noopener"><code>src/a#b.ts:`,
    );
    expect(page).toContain(`href="${address}${lineOf('override read')}" rel="noopener"`);
    expect(page).toContain('aria-label="Source of read"');
    // The heading of the page has the link too, as the last badge.
    const [heading = ''] = /<div class="tdc-title">.*<\/div>/.exec(page) ?? [];
    expect(heading).toContain(
      `</ul><a class="tdc-badge" data-badge="source" href="${address}${lineOf('export class NamedStore')}" rel="noopener" title="Source of NamedStore">`,
    );
  });

  it('shows the path with no link when there is no address, and refuses one with no file', async () => {
    const { code, err } = await build('plain', {});
    expect(code, err).toBe(0);
    const page = read('plain/1.0.0/en/api/@fx/store/NamedStore.html');
    expect(page).toContain('Source: <code>src/a#b.ts:');
    expect(page).not.toMatch(/tdc-source-link|data-badge="source"/);
    const wrong = await build('wrong', { site: { source: 'https://git.example/fx' } });
    expect(wrong.code).toBe(2);
    expect(wrong.err).toContain('/site/source');
  });
});

describe('site.logo and site.favicon', () => {
  it('are on every page, with a copy in the folder of the version', () => {
    for (const path of ['en/index.html', 'fr/index.html', 'en/api/@fx/store/size.html']) {
      const page = read(`site/1.0.0/${path}`);
      const icons = [...page.matchAll(/<link rel="icon" href="([^"]+)\?v=\w+" (.*)>/g)];
      expect(icons.map(([, href = '', rest]) => [href.replace(/^(?:\.\.\/)+/, ''), rest])).toEqual([
        [
          'assets/brand/favicon-dark.svg',
          'type="image/svg+xml" sizes="any" data-scheme="dark" media="(prefers-color-scheme: dark)"',
        ],
        [
          'assets/brand/favicon.svg',
          'type="image/svg+xml" sizes="any" data-scheme="light" media="(prefers-color-scheme: light)"',
        ],
      ]);
      expect(page, path).toMatch(
        /tdc-logo-light" src="[^"]+logo\.svg\?v=\w+" alt="" width="120" height="32"/,
      );
      expect(page, path).toMatch(
        /tdc-logo-dark" src="[^"]+logo-dark\.svg\?v=\w+" alt="" width="120" height="33"/,
      );
    }
    expect(read('site/1.0.0/assets/brand/logo-dark.svg')).toBe(read('brand/night.svg'));
  });

  it('are on the pages of the root, from the version that they use', () => {
    const page = read('site/versions.en.html');
    expect(page).toContain('src="1.0.0/assets/brand/logo.svg?v=');
    expect(page).toContain('<link rel="icon" href="1.0.0/assets/brand/favicon.svg?v=');
  });

  it('give no broken link', () => {
    const files = textTree(join(dir, 'site'));
    expect(siteProblems(files).broken).toEqual([]);
  });

  it('give a new address after a change of the image, so a browser does not show the old one', async () => {
    const addressOf = (site: string): string | undefined =>
      /logo\.svg\?v=(\w+)/.exec(read(`${site}/1.0.0/en/index.html`))?.[1];
    const config = { site: { logo: 'brand/logo.svg' } };
    await build('before', config);
    writeFileSync(join(dir, 'brand/logo.svg'), '<svg viewBox="0 0 120 32"><path d="M0 0"/></svg>');
    await build('after', config);
    expect(addressOf('before')).toBeDefined();
    expect(addressOf('after')).not.toBe(addressOf('before'));
  });

  it('refuse a file that is not an image, and copy nothing', async () => {
    writeFileSync(join(dir, '.env'), 'TOKEN=1');
    const { code, err } = await build('secret', { site: { logo: '.env' } });
    expect(code).toBe(2);
    expect(err).toContain('/site/logo');
    expect(existsSync(join(dir, 'secret'))).toBe(false);
  });
});
