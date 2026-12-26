/**
 * @fileoverview
 * @summary End-to-end tests of milestone M4: the linked model of the pnpm fixture, the lint rules, and the CLI commands.
 * @author MathAid
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { lintModel } from '@tsdocurator/core/linker';
import type { IDocModel, IDocSymbol } from '@tsdocurator/core/model';
import { MODEL_SCHEMA_VERSION, type IPlugin } from '@tsdocurator/core/plugin';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createModel, run } from '../src/index.ts';
import {
  TYPESCRIPT_FROM,
  capture,
  installedPnpmFixture,
  schemaErrors,
  type IInstalledFixture,
} from './helpers.ts';

/**
 * @summary The installed copy of the pnpm fixture.
 * @type {IInstalledFixture}
 */
let fixture: IInstalledFixture;

/**
 * @summary The linked model of the fixture.
 * @type {IDocModel}
 */
let model: IDocModel;

beforeAll(async () => {
  fixture = installedPnpmFixture();
  model = await createModel(fixture.dir, {
    workers: 0,
    typescript: 'typescript',
    typescriptFrom: TYPESCRIPT_FROM,
  });
}, 180_000);

afterAll(() => fixture?.remove());

/**
 * @summary Returns a symbol of the model, and fails the test when it is missing.
 * @param {string} ref The symbol reference.
 * @returns {IDocSymbol} The symbol.
 */
function symbol(ref: string): IDocSymbol {
  const found = model.symbols[ref];
  expect(found, ref).toBeDefined();
  return found as IDocSymbol;
}

describe('the linked model', () => {
  it('validates against the model schema and has no absolute paths', () => {
    expect(schemaErrors(JSON.parse(JSON.stringify(model)))).toEqual([]);
    const text = JSON.stringify(model);
    expect(text).not.toContain(fixture.dir.replace(/\\/g, '/'));
    expect(text).not.toMatch(/"(?:file|external)":"(?:\.\.\/|[A-Za-z]:\/|\/)/);
  });

  it('gives each symbol a reference at its page, with members, statics and private names', () => {
    expect(symbol('@fx/lib-barrels:PriorityQueue').page).toEqual({
      module: '@fx/lib-barrels',
      name: 'PriorityQueue',
      reason: 'entry',
    });
    expect(symbol('@fx/lib-barrels:PriorityQueue#peek').parent).toBe(
      '@fx/lib-barrels:PriorityQueue',
    );
    expect(symbol('@fx/lib-barrels:PriorityQueue#"#heap"').modifiers).toEqual([
      'private',
      'readonly',
    ]);
    expect(symbol('@fx/lib-barrels:limit').name).toBe('clamp');
    expect(symbol('@fx/lib-barrels:text.padStart').page.reason).toBe('namespace');
    expect(symbol('@fx/lib-flat/math:Direction.North').kind).toBe('enum-member');
    expect(symbol('@fx/web-app/src/services/greeter.ts:Greeter.count').modifiers).toEqual([
      'static',
    ]);
    expect(symbol('@fx/lib-links:Square').source.file).toBe('packages/lib-links/src/shapes.ts');
  });

  it('marks the project with compile errors as failed', () => {
    expect(model.projects.find((project) => project.info.name === '@fx/lib-broken')?.status).toBe(
      'failed',
    );
    expect(model.diagnostics).toContainEqual(
      expect.objectContaining({
        source: 'program',
        code: 'TS2322',
        file: 'packages/lib-broken/src/index.ts',
        line: 4,
        column: 9,
      }),
    );
  });

  it('resolves every kind of reference, and picks overloads', () => {
    const targets = Object.fromEntries(
      symbol('@fx/lib-links:describe').links.map((link) => [
        link.text,
        [link.target, link.resolvedBy],
      ]),
    );
    expect(targets).toEqual({
      'format(string)': [{ ref: '@fx/lib-links:format', signature: 1 }, 'checker'],
      '@fx/lib-links!format:2': [{ ref: '@fx/lib-links:format', signature: 1 }, 'linker'],
      'module:@fx/lib-links~Square': [{ ref: '@fx/lib-links:Square' }, 'linker'],
      Direction: [{ ref: '@fx/lib-flat/math:Direction' }, 'linker'],
      'https://example.com/docs': [{ url: 'https://example.com/docs' }, 'linker'],
      NoSuchThing: [undefined, undefined],
    });
    expect(symbol('@fx/lib-links:Square').links.map((link) => link.target?.ref)).toEqual([
      '@fx/lib-links:IShape',
      '@fx/lib-barrels:PriorityQueue#peek',
    ]);
    expect(symbol('@fx/lib-links:Square.queue').links[0]?.target?.ref).toBe(
      '@fx/lib-links:Square#area',
    );
    expect(symbol('@fx/lib-barrels:PriorityQueue#peek').links[0]?.target?.ref).toBe(
      '@fx/lib-barrels:PriorityQueue#dequeue',
    );
  });

  it('links type references, also into another package', () => {
    expect(symbol('@fx/lib-links:Square.queue').signatures?.[0]?.returnType?.references).toEqual([
      { start: 0, end: 13, target: '@fx/lib-barrels:PriorityQueue' },
      { start: 14, end: 20, target: '@fx/lib-links:Square' },
    ]);
    expect(
      symbol('@fx/lib-barrels:PriorityQueue').heritage?.implements[0]?.references?.[0]?.target,
    ).toBe('@fx/lib-barrels:ICollection');
  });

  it('applies {@inheritDoc}, the Javadoc inheritance, @since and parameter property docs', () => {
    const square = symbol('@fx/lib-links:Square#area');
    expect(square.inheritedFrom).toBe('@fx/lib-links:IShape#area');
    expect(square.doc?.blocks.map((block) => block.canonicalName)).toEqual(['param', 'returns']);
    const circle = symbol('@fx/lib-links:Circle#area');
    expect(circle.inheritedFrom).toBe('@fx/lib-links:IShape#area');
    expect(circle.doc?.blocks.map((block) => block.canonicalName)).toEqual([
      'remarks',
      'param',
      'returns',
    ]);
    expect(symbol('@fx/lib-links:Square').since).toBe('2.1.0');
    expect(symbol('@fx/lib-barrels:RingBuffer#capacity').doc).toBeDefined();
  });

  it('resolves the references of file overviews', () => {
    const links = model.projects.find(
      (project) => project.info.name === '@fx/lib-links',
    )?.moduleLinks;
    expect(links?.['@fx/lib-links/src/index.ts']?.[0]?.target).toEqual({
      ref: '@fx/lib-links:Square',
    });
  });

  it('gives the same model on a second run', async () => {
    const again = await createModel(fixture.dir, {
      workers: 2,
      typescript: 'typescript',
      typescriptFrom: TYPESCRIPT_FROM,
    });
    expect(JSON.stringify(again)).toBe(JSON.stringify(model));
  }, 180_000);
});

describe('the lint rules and diagnostics', () => {
  it('report exactly the problems that the fixture has on purpose', () => {
    const problems = [...model.diagnostics, ...lintModel(model)]
      .filter((problem) => problem.source !== 'program')
      .map((problem) => `${problem.file}:${problem.line} ${problem.code}`);
    expect(problems.sort()).toEqual(
      [
        'packages/lib-links/src/format.ts:18 reference-syntax',
        'packages/lib-links/src/format.ts:19 reference-syntax',
        'packages/lib-links/src/format.ts:22 unresolved-link',
        'packages/lib-links/src/format.ts:26 missing-param',
        'packages/lib-links/src/format.ts:26 unknown-param',
        'packages/lib-links/src/format.ts:30 missing-doc',
        // The resources of the fixture link to a missing file, a secret, a file out of the
        // workspace and a symbol that does not exist, on purpose (M8).
        'docs/notes/LINKS.md:11 broken-link',
        'docs/notes/LINKS.md:11 outside-workspace',
        'docs/notes/LINKS.md:11 secret-file',
        'docs/notes/LINKS.md:13 unresolved-link',
        // The example files have no marker, an unknown runtime, an id that is not unique and a
        // reference that does not resolve, on purpose (M8.2).
        'packages/lib-barrels/src/collections/EXAMPLES.md:42 example-marker',
        'packages/lib-barrels/src/text/EXAMPLES.md:5 example-id',
        'packages/lib-barrels/src/text/EXAMPLES.md:5 example-runtime',
        'packages/lib-barrels/src/text/EXAMPLES.md:9 unresolved-link',
      ].sort(),
    );
  });
});

describe('the tags of a workspace (B-002)', () => {
  /**
   * @summary A workspace with two packages that share one `tsdoc.json`.
   * @type {string}
   */
  let folder: string;

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), 'tsdocurator-tags-'));
    const files: Readonly<Record<string, string>> = {
      'package.json': '{ "private": true, "workspaces": ["packages/*"] }',
      'package-lock.json': '{}',
      'tsdoc.json': '{ "tagDefinitions": [{ "tagName": "@route", "syntaxKind": "block" }, {}] }',
      ...Object.fromEntries(
        ['a', 'b'].flatMap((name) => [
          [`packages/${name}/package.json`, `{ "name": "${name}", "main": "./index.ts" }`],
          [
            `packages/${name}/tsconfig.json`,
            '{ "compilerOptions": { "noEmit": true, "types": [] }, "files": ["index.ts"] }',
          ],
          [
            `packages/${name}/index.ts`,
            '/**\n * One route.\n * @route GET /\n * @owner api\n */\nexport const a = 1;\n',
          ],
        ]),
      ),
    };
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      writeFileSync(join(folder, path), content);
    }
  });

  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it('come from tsdoc.json and from plugins, and a problem in the file is reported one time', async () => {
    const options = { workers: 0, typescript: 'typescript', typescriptFrom: TYPESCRIPT_FROM };
    const lines = (model: IDocModel): string[] =>
      model.diagnostics.map((each) => `${each.file ?? ''} ${each.code} ${each.message}`);
    const own = await createModel(folder, options);
    expect(lines(own)).toEqual([
      expect.stringMatching(/^tsdoc\.json tsdoc-config A tag in .* has no valid "tagName"/),
      expect.stringMatching(/^packages\/a\/index\.ts unknown-tag The tag "@owner"/),
      expect.stringMatching(/^packages\/b\/index\.ts unknown-tag The tag "@owner"/),
    ]);
    const plugin: IPlugin = {
      name: 'owners',
      schemaVersion: MODEL_SCHEMA_VERSION,
      hooks: {
        tag: {
          definitions: [
            { name: 'owner', syntax: 'text', placements: ['block'], standards: ['custom'] },
          ],
        },
      },
    };
    // One worker thread, so the definitions also pass between threads.
    const withPlugin = await createModel(folder, { ...options, workers: 1, plugins: [plugin] });
    expect(withPlugin.diagnostics.map((each) => each.code)).toEqual(['tsdoc-config']);
  }, 60_000);
});

describe('the CLI', () => {
  /**
   * @summary The arguments that name the TypeScript of the tests. The test runs from the repository root.
   * @type {readonly string[]}
   */
  const ts: readonly string[] = ['--typescript', 'typescript', '--workers', '0'];

  it('lint prints the problems and exits with 1 for the compile error', async () => {
    const output = capture();
    expect(await run(['lint', fixture.dir, ...ts], output)).toBe(1);
    expect(output.out()).toContain('packages/lib-broken/src/index.ts:4:9 error TS2322');
    // The compile error and the secret file of docs/notes/LINKS.md are the errors.
    expect(output.err()).toMatch(/^2 errors, 11 warnings, 2 suggestions\.$/m);
  }, 180_000);

  it('json writes the model to a file', async () => {
    const output = capture();
    const out = join(fixture.dir, 'out', 'model.json');
    expect(await run(['json', fixture.dir, '--out', out, ...ts], output)).toBe(0);
    expect(existsSync(out)).toBe(true);
    expect(schemaErrors(JSON.parse(readFileSync(out, 'utf8')))).toEqual([]);
  }, 180_000);

  it('doctor reports the project with compile errors', async () => {
    const output = capture();
    expect(await run(['doctor', fixture.dir, '--typescript', 'typescript'], output)).toBe(1);
    expect(output.out()).toContain('Workspace: pnpm, 6 projects.');
    expect(output.out()).toContain('error packages/lib-broken/tsconfig.json: 1 compile error.');
  }, 180_000);

  it('shows help and refuses wrong arguments', async () => {
    expect(await run(['--help'], capture())).toBe(0);
    expect(await run([], capture())).toBe(2);
    expect(await run(['publish'], capture())).toBe(2);
    expect(await run(['lint', '--workers', 'many'], capture())).toBe(2);
    expect(await run(['lint', '--colour'], capture())).toBe(2);
  });
});
