/**
 * @fileoverview
 * @summary Tests of the structure check: each rule finds the code that breaks it, and a correct package has no problem.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import { commonProblems, layoutProblems, type IPackageSources } from '../check-structure.ts';

/** The first line of each file. */
const OVERVIEW = '/** @fileoverview A file. */\n';

/**
 * @summary Makes a package with the folder `demo`.
 * @param {Readonly<Record<string, string>>} files The code of each file, by its path in `src`.
 * @param {readonly string[]} [examples] The folders with an `EXAMPLES.md`. Default: only `src`.
 * @returns {IPackageSources} The package. Its entry point is `index.ts`.
 */
function demo(
  files: Readonly<Record<string, string>>,
  examples: readonly string[] = ['.'],
): IPackageSources {
  return {
    folder: 'demo',
    files: Object.entries(files).map(([path, text]) => ({ path, text: OVERVIEW + text })),
    entries: ['index.ts'],
    examples,
  };
}

/**
 * @summary Returns the layout problems as lines.
 * @param {Readonly<Record<string, string>>} files The code of each file.
 * @param {readonly string[]} [examples] The folders with an `EXAMPLES.md`.
 * @returns {string[]} One line for each problem: the path and the message.
 */
function layout(files: Readonly<Record<string, string>>, examples?: readonly string[]): string[] {
  return layoutProblems(demo(files, examples)).map(({ path, message }) => `${path}: ${message}`);
}

describe('commonProblems', () => {
  it.each([
    ['a default export', 'export default 1;', 'default export'],
    ['a default function', 'export default function run(): void {}', 'default export'],
    ['a variable that can change', 'export let count = 0;', 'can change'],
    ['a file with only a comment', '', 'no code'],
    ['an import with no extension', "import { a } from './a';\na();", 'ends in ".ts"'],
    ['an import of ".js" in src', "import { a } from './a.js';\na();", 'ends in ".ts"'],
    ['a throw with no tag', 'function run(): void { throw new Error(); }', 'has run,'],
    ['a member that throws', 'class A { b(): void { throw new Error(); } }', 'has b,'],
    [
      'a throw in a catch',
      'function run(): void { try { a(); } catch { throw new Error(); } }',
      'has run,',
    ],
  ])('reports %s', (_name, code, message) => {
    const problems = commonProblems(demo({ 'demo.ts': code }));
    expect(problems.map((problem) => problem.message)).toEqual([expect.stringContaining(message)]);
  });

  it.each([
    [
      'a throw with a tag',
      '/** @throws {Error} Always. */\nfunction run(): void { throw new Error(); }',
    ],
    [
      'a throw that the function catches',
      'function run(): void { try { throw new Error(); } catch {} }',
    ],
    ['an error that goes on', 'function run(): void { try { a(); } catch (e) { throw e; } }'],
    [
      'a callback that throws',
      'function run(): () => void { return () => { throw new Error(); }; }',
    ],
  ])('accepts %s', (_name, code) => {
    expect(commonProblems(demo({ 'demo.ts': code }))).toEqual([]);
  });

  it('accepts "export *" at the root and one level below, and reports it deeper', () => {
    const code = "export * from './x.ts';";
    const files = { 'index.ts': code, 'a/index.ts': code, 'a/b/index.ts': code, 'demo.ts': code };
    expect(commonProblems(demo(files)).map((problem) => problem.path)).toEqual([
      'a/b/index.ts',
      'demo.ts',
    ]);
  });

  it('accepts a "#!" line before the @fileoverview, and reports a file with none', () => {
    const files = [
      { path: 'bin.ts', text: `#!/usr/bin/env node\n${OVERVIEW}run();` },
      { path: 'late.ts', text: `run();\n${OVERVIEW}` },
      { path: 'none.ts', text: '/** Runs. */\nrun();' },
    ];
    const problems = commonProblems({ folder: 'demo', files, entries: [], examples: [] });
    expect(problems.map((problem) => problem.path)).toEqual(['late.ts', 'none.ts']);
  });

  it('accepts the import of a browser script in assets', () => {
    const code = "export { a } from '../assets/js/a.js';";
    expect(commonProblems(demo({ 'demo.ts': code }))).toEqual([]);
  });
});

describe('layoutProblems', () => {
  /** A package that obeys each rule. */
  const good = {
    'index.ts':
      "export { run } from './demo.ts';\nexport type { TSize } from './demo.types.ts';\nexport { SIZES } from './demo.const.ts';\nexport { read } from './files/index.ts';",
    'demo.ts':
      "import { join } from 'node:path';\nimport type { Server } from 'node:http';\n\nimport { SIZES } from './demo.const.ts';\n\nconst cache = new Map<string, Server>();\nexport const run = (): string => join(SIZES[0], String(cache.size));",
    'demo.types.ts':
      "import type { SIZES } from './demo.const.ts';\n\nexport type TSize = (typeof SIZES)[number];",
    'demo.const.ts': "export const SIZES = Object.freeze(['s', 'm'] as const);",
    'files/index.ts': "export { read } from './files.io.ts';",
    'files/files.io.ts':
      "import { readFileSync } from 'node:fs';\n\nexport const read = (path: string): string => readFileSync(path, 'utf8');",
    'bin/bin.ts':
      "import { argv } from 'node:process';\n\nimport { run } from '../index.ts';\n\nrun(argv);",
  };

  it('accepts a package that obeys', () => {
    expect(layout(good, ['.', 'files'])).toEqual([]);
  });

  it('asks for examples of the public modules only', () => {
    const files = { ...good, 'inner/index.ts': "export { a } from './inner.ts';" };
    const inner = { ...files, 'inner/inner.ts': 'export const a = 1;' };
    expect(layout(inner, [])).toEqual([
      '.: is a public module with no EXAMPLES.md (TC-07)',
      'files: is a public module with no EXAMPLES.md (TC-07)',
    ]);
  });

  it.each([
    ['a name with no role', 'urls.ts', 'export const a = 1;', 'no role name'],
    ['the role of another module', 'other.types.ts', 'export type TA = 1;', 'no role name'],
    ['code in a types file', 'demo.types.ts', 'export const a = 1;', 'run-time code'],
    [
      'an import that TypeScript does not remove from a types file',
      'demo.types.ts',
      "import { type SIZES } from './demo.const.ts';\nexport type TSize = typeof SIZES;",
      'run-time code',
    ],
    ['a type outside a types file', 'demo.ts', 'export type TA = 1;', 'exports the type TA'],
    ['an interface outside a types file', 'demo.ts', 'export interface IA {}', 'the type IA'],
    ['code in a barrel', 'index.ts', 'export const a = 1;', 'barrel with code'],
    ['I/O in the main file', 'demo.ts', "import 'node:fs';", 'node:fs'],
    [
      'I/O with no "node:"',
      'demo.ts',
      "import { spawn } from 'child_process';\nspawn('a');",
      'I/O',
    ],
    ['an array that can change', 'demo.ts', 'export const A = [1];', 'not frozen'],
    ['an object that can change', 'demo.ts', 'export const A = { a: 1 } as const;', 'not frozen'],
    ['an export list', 'demo.ts', 'const A = [1];\nexport { A };', 'not frozen'],
    ['a Set', 'demo.ts', "export const A = new Set(['a']);", 'a Set or a Map'],
    ['a frozen Map', 'demo.ts', 'export const A = Object.freeze(new Map());', 'a Set or a Map'],
    ['a table', 'demo.ts', "const names = ['a'];\nexport const a = 1;", 'when the file loads'],
    ['a frozen table', 'demo.ts', 'const names = Object.freeze({ a: 1 });', 'when the file loads'],
    ['a full Set', 'demo.ts', "const names = new Set(['a']);", 'when the file loads'],
    [
      'a helper that needs the main file',
      'demo.utils.ts',
      "import { run } from './demo.ts';\n\nexport const twice = (): string => run() + run();",
      'cannot import that file',
    ],
    [
      'a helper that reads the disk',
      'demo.utils.ts',
      "import { read } from './files/files.io.ts';\n\nexport const twice = (): string => read('a');",
      'has no I/O',
    ],
    [
      'a barrel that reaches into a module',
      'index.ts',
      "export { read } from './files/files.io.ts';",
      'index.ts below it',
    ],
    ['a barrel that looks up', 'files/index.ts', "export { run } from '../index.ts';", 'below it'],
  ])('reports %s', (_name, path, code, message) => {
    const files = { ...good, [path]: code };
    const problems = layout(files, ['.', 'files']).filter((line) => line.startsWith(`${path}: `));
    expect(problems).toContainEqual(expect.stringContaining(message));
  });

  it('reports a folder with no index.ts', () => {
    expect(layout({ ...good, 'a/a.ts': 'export const a = 1;' }, ['.', 'files'])).toEqual([
      'a/a.ts: is in a folder with no index.ts',
    ]);
  });

  it('reports a cycle once, and accepts one that goes through a types file', () => {
    const cycle = {
      'a/index.ts': "export { a } from './a.ts';",
      'a/a.ts':
        "import type { b } from '../b/b.ts';\n\nexport const a = (it: typeof b): unknown => it;",
      'b/index.ts': "export { b } from './b.ts';",
      'b/b.ts': "import { a } from '../a/a.ts';\n\nexport const b = (): unknown => a(b);",
    };
    expect(layout(cycle)).toEqual(['a/a.ts: is in an import cycle: a/a.ts, b/b.ts']);
    const types = {
      'a/index.ts': "export { a } from './a.ts';",
      'a/a.ts':
        "import type { TB } from '../b/b.types.ts';\n\nexport const a = (it: TB): TB => it;",
      'b/index.ts': "export type { TB } from './b.types.ts';",
      'b/b.types.ts': "import type { a } from '../a/index.ts';\n\nexport type TB = typeof a | 1;",
    };
    expect(layout(types)).toEqual([]);
  });
});
