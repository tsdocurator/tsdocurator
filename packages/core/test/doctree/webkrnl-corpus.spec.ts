/**
 * @fileoverview
 * @summary The exit test of milestone M1: every doc comment of WebKrnl parses with no unknown tag.
 * @description
 * The test reads the declaration files of the canary build of `@webkrnl/*`, which keep
 * the doc comments of the source. It parses every doc comment with the standard tags and
 * checks two things:
 *
 * 1. No comment has an `unknown-tag` diagnostic (the exit criterion in `docs/MILESTONES.md`).
 * 2. Each comment survives a round trip: parse, print, parse gives the same tree.
 *
 * The packages are dev dependencies of `@tsdocurator/core`, at the canary of the `webkrnl`
 * catalog: the core, the five groups and the platform. When no package is installed, the test fails, so the corpus cannot vanish
 * without notice.
 * @author MathAid
 */

import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { parseDocComment, printDocComment, type IDocDiagnostic } from '../../src/doctree/index.ts';
import { withoutRanges } from './helpers.ts';

/**
 * @summary The folder of pnpm's virtual store, where the `@webkrnl/*` packages are.
 * @type {string}
 */
const STORE = join(dirname(fileURLToPath(import.meta.url)), '../../../../node_modules/.pnpm');

/**
 * @summary The pattern of one doc comment in a declaration file.
 * @type {RegExp}
 */
const DOC_COMMENT = /\/\*\*(?!\/)[\s\S]*?\*\//g;

/**
 * @summary Lists the files under a folder, at any depth, whose names end with a suffix.
 * @param {string} folder The folder.
 * @param {string} suffix The end of the file names.
 * @returns {string[]} The paths of the files.
 */
function filesUnder(folder: string, suffix: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      found.push(...filesUnder(path, suffix));
    } else if (entry.name.endsWith(suffix)) {
      found.push(path);
    }
  }
  return found;
}

/**
 * @summary The `dist` folders of the installed `@webkrnl/*` packages, one for each package.
 * @type {string[]}
 */
const DIST_FOLDERS = [
  ...new Set(
    readdirSync(STORE)
      .filter((entry) => entry.startsWith('@webkrnl+'))
      .flatMap((entry) => {
        const scope = join(STORE, entry, 'node_modules', '@webkrnl');
        return readdirSync(scope).map((name) => realpathSync(join(scope, name, 'dist')));
      }),
  ),
];

/**
 * @summary Every doc comment of the corpus, with the file it comes from.
 * @type {{ file: string, text: string }[]}
 */
const COMMENTS = DIST_FOLDERS.flatMap((folder) =>
  filesUnder(folder, '.d.ts').flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(DOC_COMMENT)].map((match) => ({
      file,
      text: match[0],
    })),
  ),
);

describe('the WebKrnl corpus', () => {
  it('has the packages and their comments', () => {
    expect(DIST_FOLDERS.length).toBeGreaterThanOrEqual(7);
    expect(COMMENTS.length).toBeGreaterThan(1000);
  });

  it('has no unknown tags', () => {
    const unknown: string[] = [];
    for (const { file, text } of COMMENTS) {
      for (const diagnostic of parseDocComment(text).diagnostics) {
        if (diagnostic.code === 'unknown-tag') {
          unknown.push(`${file}: ${diagnostic.message}`);
        }
      }
    }
    expect(unknown).toEqual([]);
  });

  it('has no parse errors', () => {
    const errors: string[] = [];
    for (const { file, text } of COMMENTS) {
      const found: IDocDiagnostic[] = [...parseDocComment(text).diagnostics];
      for (const diagnostic of found.filter((entry) => entry.severity === 'error')) {
        errors.push(
          `${file}: ${diagnostic.code} ${diagnostic.message} ${JSON.stringify(text.slice(diagnostic.range.start, diagnostic.range.end + 20))}`,
        );
      }
    }
    expect(errors).toEqual([]);
  });

  it('survives a round trip', () => {
    const changed: string[] = [];
    for (const { file, text } of COMMENTS) {
      const first = parseDocComment(text).comment;
      const second = parseDocComment(printDocComment(first)).comment;
      if (JSON.stringify(withoutRanges(first)) !== JSON.stringify(withoutRanges(second))) {
        changed.push(`${file}: ${text.slice(0, 80)}`);
      }
    }
    expect(changed).toEqual([]);
  });
});
