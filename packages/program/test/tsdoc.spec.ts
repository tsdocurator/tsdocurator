/**
 * @fileoverview
 * @summary Tests of the `tsdoc.json` of a project: where it is found, what it extends, and that the extraction uses it (B-002).
 * @author MathAid
 */

import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { IDocProblem, IProjectExtraction } from '@tsdocurator/core/model';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  extractProject,
  extractProjects,
  findTsdocFile,
  loadTypeScript,
  readProjectTags,
} from '../src/index.ts';
import { PACKAGE_DIR, TYPESCRIPTS } from './helpers.ts';

/**
 * @summary The TypeScript that reads the `tsdoc.json` files.
 * @type {typeof import('typescript')}
 */
const { ts } = loadTypeScript({ from: PACKAGE_DIR });

/**
 * @summary A workspace in a temporary folder. Each test writes its own files.
 * @type {string}
 */
let root: string;

beforeEach(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), 'tsdocurator-tsdoc-')));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

/**
 * @summary Writes files into the workspace.
 * @param {Readonly<Record<string, unknown>>} files Path to content. An object is written as JSON.
 */
function write(files: Readonly<Record<string, unknown>>): void {
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  }
}

/**
 * @summary A `tsdoc.json` with one block tag for each name.
 * @param {readonly string[]} names The names, with `@`.
 * @param {Readonly<Record<string, unknown>>} [more={}] More fields.
 * @returns {object} The content.
 */
function tags(names: readonly string[], more: Readonly<Record<string, unknown>> = {}): object {
  return {
    ...more,
    tagDefinitions: names.map((tagName) => ({ tagName, syntaxKind: 'block' })),
  };
}

/**
 * @summary The codes and the messages of the comment problems of an extraction.
 * @param {IProjectExtraction} extraction The extraction.
 * @returns {string[]} One line for each problem.
 */
const problemsOf = (extraction: IProjectExtraction): string[] =>
  extraction.docProblems.map(
    ({ diagnostic }: IDocProblem) => `${diagnostic.code}: ${diagnostic.message}`,
  );

describe('findTsdocFile', () => {
  it('takes the nearest file, and looks no higher than the root', () => {
    write({
      'tsdoc.json': {},
      'work/tsdoc.json': {},
      'work/packages/a/tsdoc.json': {},
      'work/packages/b/tsconfig.json': {},
      'other/tsconfig.json': {},
    });
    const work = join(root, 'work');
    expect(findTsdocFile(join(work, 'packages/a'), work)).toBe(join(work, 'packages/a/tsdoc.json'));
    expect(findTsdocFile(join(work, 'packages/b'), work)).toBe(join(work, 'tsdoc.json'));
    // Without a root, or outside it, only the folder of the project counts.
    expect(findTsdocFile(join(work, 'packages/b'))).toBeUndefined();
    expect(findTsdocFile(join(root, 'other'), work)).toBeUndefined();
    // The file above the root is never read.
    rmSync(join(work, 'tsdoc.json'));
    expect(findTsdocFile(join(work, 'packages/b'), work)).toBeUndefined();
  });
});

describe('readProjectTags', () => {
  it('reads comments and extends, with each path relative to its own file', () => {
    write({
      'packages/a/tsdoc.json': `{
        // A comment, as in a tsconfig.json
        "extends": ["../../config/tsdoc.json", "@company/tsdoc/tsdoc.json"],
        "tagDefinitions": [{ "tagName": "@own", "syntaxKind": "block" },],
      }`,
      'config/tsdoc.json': tags(['@shared'], { extends: ['./base/tsdoc.json'] }),
      'config/base/tsdoc.json': tags(['@base']),
      'packages/a/node_modules/@company/tsdoc/package.json': { name: '@company/tsdoc' },
      'packages/a/node_modules/@company/tsdoc/tsdoc.json': tags(['@company']),
    });
    const { registry, problems, file } = readProjectTags(ts, join(root, 'packages/a'), { root });
    expect(problems).toEqual([]);
    expect(file).toBe(join(root, 'packages/a/tsdoc.json'));
    for (const name of ['own', 'shared', 'base', 'company', 'param']) {
      expect(registry.get(name), name).toBeDefined();
    }
  });

  it('reports each problem with a relative path, and keeps the other tags', () => {
    write({
      'tsdoc.json': {
        extends: ['./missing.json', './broken.json', '@company/none/tsdoc.json'],
        tagDefinitions: [
          { tagName: 'no-at', syntaxKind: 'block' },
          { tagName: '@good', syntaxKind: 'block' },
        ],
      },
      'broken.json': '{ "secret": "do-not-print" ',
      'packages/a/tsconfig.json': {},
    });
    const { registry, problems } = readProjectTags(ts, join(root, 'packages/a'), { root });
    expect(registry.get('good')).toBeDefined();
    expect(problems.map((problem) => problem.file)).toEqual(Array(4).fill('../../tsdoc.json'));
    const text = problems.map((problem) => problem.message).join('\n');
    expect(text).toContain('"../../missing.json" cannot be read: the file does not exist.');
    expect(text).toContain('"../../broken.json" cannot be read:');
    expect(text).toContain('"@company/none/tsdoc.json" cannot be read');
    expect(text).toContain('has no valid "tagName"');
    expect(text).not.toContain('do-not-print');
    expect(text).not.toContain(root);
  });

  it('works when the file itself is broken, or when there is none', () => {
    const definition = {
      name: 'route',
      syntax: 'text',
      placements: ['block'],
      standards: ['custom'],
    } as const;
    const none = readProjectTags(ts, root, { definitions: [definition] });
    expect(none.file).toBeUndefined();
    expect(none.registry.get('route')).toBeDefined();
    write({ 'tsdoc.json': '{ "tagDefinitions": [' });
    const broken = readProjectTags(ts, root, { definitions: [definition] });
    expect(broken.problems).toHaveLength(1);
    expect(broken.registry.get('route')).toBeDefined();
    expect(broken.registry.get('param')).toBeDefined();
  });
});

describe('the extraction (B-002)', { timeout: 60_000 }, () => {
  /**
   * @summary Two projects whose comments use tags that no standard has.
   * @type {Readonly<Record<string, unknown>>}
   */
  const projects = Object.fromEntries(
    ['a', 'b'].flatMap((name) => [
      [
        `packages/${name}/tsconfig.json`,
        { compilerOptions: { strict: true, noEmit: true, types: [] }, files: ['index.ts'] },
      ],
      [
        `packages/${name}/index.ts`,
        '/**\n * One route.\n * @route GET /users\n * @owner api\n */\nexport const users = 1;\n',
      ],
    ]),
  );

  it.each(TYPESCRIPTS)('knows the tags of the file and of plugins, with %s', (typescript) => {
    write({ ...projects, 'tsdoc.json': tags(['@route']) });
    const request = {
      config: join(root, 'packages/a/tsconfig.json'),
      typescript,
      typescriptFrom: PACKAGE_DIR,
    };
    expect(problemsOf(extractProject(request))).toHaveLength(2);
    expect(problemsOf(extractProject({ ...request, root }))).toEqual([
      expect.stringContaining('unknown-tag: The tag "@owner"'),
    ]);
    const owner = {
      name: 'owner',
      syntax: 'text',
      placements: ['block'],
      standards: ['custom'],
    } as const;
    const extraction = extractProject({ ...request, root, tags: [owner] });
    expect(problemsOf(extraction)).toEqual([]);
    expect(extraction.tagProblems).toBeUndefined();
  });

  it('gives the tags to the worker threads', async () => {
    write({ ...projects, 'tsdoc.json': tags(['@route', '@owner', 'wrong']) });
    const results = await extractProjects(
      ['a', 'b'].map((name) => ({
        config: join(root, `packages/${name}/tsconfig.json`),
        typescript: 'typescript',
        typescriptFrom: PACKAGE_DIR,
        root,
      })),
      { workers: 2 },
    );
    expect(results.map(problemsOf)).toEqual([[], []]);
    expect(results.map((result) => result.tagProblems?.length)).toEqual([1, 1]);
  });
});
