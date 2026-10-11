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
  const parent = mkdtempSync(join(tmpdir(), 'altjsdoc-cli-'));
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
 * @returns {ISiteProblems} The broken links and the unlinked references.
 */
export function siteProblems(files: ReadonlyMap<string, string>): ISiteProblems {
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
    for (const match of text.matchAll(/class="ajd-unlinked">(.*?)<\/span>/g)) {
      unlinked.push(`${path}: ${match[1]}`);
    }
    for (const match of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const href = (match[1] as string).replace(/&amp;/g, '&');
      if (/^[a-z]+:/i.test(href)) {
        continue;
      }
      const [file = '', fragment] = href.split('#');
      const target =
        file === ''
          ? path
          : posix.normalize(posix.join(posix.dirname(path), decodeURIComponent(file)));
      const exists = files.has(target);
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
