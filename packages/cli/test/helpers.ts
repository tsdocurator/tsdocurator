/**
 * @fileoverview
 * @summary Helpers for the CLI tests: an installed fixture, a model validator, and in-memory output streams.
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
