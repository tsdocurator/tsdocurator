/**
 * @fileoverview
 * @summary Helpers for the CLI tests: an installed fixture, a model validator, and in-memory output streams.
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import type { IGeneratedSite, ISearchIndex } from '@tsdocurator/site';
import Ajv from 'ajv';

import type { IOutput } from '../src/index.ts';

/**
 * @summary The folder of the CLI package.
 * @type {string}
 */
export const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @summary The folder that the TypeScript of the tests resolves from.
 * @type {string}
 */
export const TYPESCRIPT_FROM = join(PACKAGE_DIR, '..', 'program');

/**
 * @summary An installed copy of a fixture.
 */
export interface IInstalledFixture {
  /** The folder of the copy. */
  readonly dir: string;
  /** Removes the copy. */
  readonly remove: () => void;
}

/**
 * @summary Copies the pnpm fixture to a temporary folder and installs it.
 * @returns {IInstalledFixture} The folder of the copy and a function that removes it.
 * @throws {Error} When the install fails.
 */
export function installedPnpmFixture(): IInstalledFixture {
  const parent = mkdtempSync(join(tmpdir(), 'tsdocurator-cli-'));
  const dir = join(parent, 'pnpm-workspace');
  cpSync(join(PACKAGE_DIR, '..', '..', 'fixtures', 'pnpm-workspace'), dir, { recursive: true });
  const result = spawnSync('pnpm install --offline', { cwd: dir, shell: true, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`pnpm install failed in ${dir}:\n${result.stdout}${result.stderr}`);
  }
  return { dir, remove: () => rmSync(parent, { recursive: true, force: true }) };
}

/**
 * @summary Checks a value against the model schema and returns the errors.
 * @param {unknown} model The value to check.
 * @returns {unknown[]} The schema errors. Empty when the value is valid.
 */
export function schemaErrors(model: unknown): unknown[] {
  const schema: object = JSON.parse(
    readFileSync(join(PACKAGE_DIR, '..', 'core', 'schema', 'model.schema.json'), 'utf8'),
  );
  const ajv = new Ajv.default({ allErrors: true, strict: false });
  const validate = ajv.compile(schema);
  return validate(model) ? [] : [...(validate.errors ?? [])];
}

/**
 * @summary Output streams that keep what the CLI writes.
 */
export interface ICapture extends IOutput {
  /** Returns the text written to standard output. */
  readonly out: () => string;
  /** Returns the text written to standard error. */
  readonly err: () => string;
}

/**
 * @summary Makes output streams that keep what the CLI writes.
 * @returns {ICapture} The streams and their text.
 */
export function capture(): ICapture {
  let out = '';
  let err = '';
  return {
    stdout: { write: (text: string) => (out += text) },
    stderr: { write: (text: string) => (err += text) },
    out: () => out,
    err: () => err,
  };
}

/**
 * @summary A result of the search engine, as far as the tests read it.
 */
export interface ISearchHit {
  /** The name of the entry. */
  readonly name: string;
}

/**
 * @summary The search index of a site after the engine unpacked it, and the search engine.
 */
export interface ILoadedSearch {
  /** The index. */
  readonly index: ISearchIndex;
  /** Finds the entries that match a query, best first. */
  readonly query: (text: string) => readonly ISearchHit[];
}

/**
 * @summary The global object of the sandbox that {@linkcode loadSearch} uses.
 */
interface ISearchSandbox {
  /** The data of the site, with the index. */
  readonly __TDC__?: {
    /** The index. */
    readonly search: ISearchIndex;
  };
  /** The engine. */
  readonly TDCSearch?: {
    /** Unpacks and prepares an index. */
    readonly prepare: (index: ISearchIndex) => ISearchIndex;
    /** Finds the entries that match a query. */
    readonly query: (index: ISearchIndex, text: string) => readonly ISearchHit[];
  };
}

/**
 * @summary Loads the search of a site as a page loads it: the engine, then the index of a locale.
 * @param {IGeneratedSite} site The site.
 * @param {string} path The path of the index, for example `1.0.0/data/search/en.js`.
 * @returns {ILoadedSearch} The index and the engine.
 */
export function loadSearch(site: IGeneratedSite, path: string): ILoadedSearch {
  const sandbox: ISearchSandbox = {};
  runInNewContext(
    `${site.files.get(`${site.folder}/assets/js/search-core.js`) ?? ''}\n${site.files.get(path) ?? ''}`,
    { globalThis: sandbox },
  );
  const engine = sandbox.TDCSearch;
  const data = sandbox.__TDC__;
  if (engine === undefined || data === undefined) {
    throw new Error(`The site has no search index at ${path}.`);
  }
  const index = engine.prepare(data.search);
  return { index, query: (text) => engine.query(index, text) };
}

/**
 * @summary The problems that {@linkcode siteProblems} finds in the files of a site.
 */
export interface ISiteProblems {
  /** The links whose file or anchor is not in the site, as `page -> href`. */
  readonly broken: string[];
  /** The texts of the references that are not links, as `page: text`. */
  readonly unlinked: string[];
}

/**
 * @summary Checks every relative link and anchor of the HTML files of a site, in memory.
 * @description
 * The function reads the `href` and `src` of each page, resolves them against the folder
 * of the page, and checks that the file is in the map and that a fragment names an `id`
 * of the target page. It skips web addresses.
 * @param {ReadonlyMap<string, string>} files The files of the site, by path.
 * @param {ReadonlyMap<string, string>} [copies] The files that the build copies, by path. A link to one is good.
 * @returns {ISiteProblems} The broken links and the unlinked references.
 */
export function siteProblems(
  files: ReadonlyMap<string, string>,
  copies: ReadonlyMap<string, string> = new Map(),
): ISiteProblems {
  const broken: string[] = [];
  const unlinked: string[] = [];
  const ids = new Map<string, Set<string>>();
  for (const [path, text] of files) {
    if (path.endsWith('.html')) {
      ids.set(
        path,
        new Set([...text.matchAll(/ id="([^"]+)"/g)].map((match) => match[1] as string)),
      );
    }
  }
  for (const [path, text] of files) {
    if (!path.endsWith('.html')) {
      continue;
    }
    for (const match of text.matchAll(/class="tdc-unlinked">(.*?)<\/span>/g)) {
      unlinked.push(`${path}: ${match[1]}`);
    }
    for (const match of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const href = (match[1] as string).replace(/&amp;/g, '&');
      if (/^[a-z]+:/i.test(href)) {
        continue;
      }
      const [address = '', fragment] = href.split('#');
      // `?v=` is the hash of the build, and `?was=` a page that moved.
      const file = address.replace(/\?.*$/, '');
      const target =
        file === ''
          ? path
          : posix.normalize(posix.join(posix.dirname(path), decodeURIComponent(file)));
      const exists = files.has(target) || copies.has(target);
      if (
        !exists ||
        (fragment !== undefined &&
          target.endsWith('.html') &&
          ids.get(target)?.has(fragment) !== true)
      ) {
        broken.push(`${path} -> ${href}`);
      }
    }
  }
  return { broken, unlinked };
}
