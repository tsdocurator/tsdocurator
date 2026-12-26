/**
 * @fileoverview
 * @summary The exit test of milestone M3 for the fixtures: the module tree of each project matches a reviewed snapshot.
 * @description
 * The pnpm and npm fixtures are installed in temporary copies. Each documented project
 * gets a text summary of its module tree, compared with the snapshot in
 * `__snapshots__/tree.spec.ts.snap`. A change to a tree shows as a readable diff to review.
 * The last tests check conflicts and cycles with small hand-made extractions.
 * @author MathAid
 */

import type { IModuleExtraction, IProjectExtraction, IProjectInfo } from '@tsdocurator/core/model';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildModuleTree, discoverWorkspace } from '../src/index.ts';
import { extract, installedFixture, summarize, type IInstalledFixture } from './helpers.ts';

/**
 * @summary The installed fixtures, by name.
 * @type {Map<string, IInstalledFixture>}
 */
const installed = new Map<string, IInstalledFixture>();

beforeAll(() => {
  installed.set('pnpm-workspace', installedFixture('pnpm-workspace', 'pnpm install --offline'));
  installed.set(
    'npm-workspaces',
    installedFixture('npm-workspaces', 'npm install --offline --no-audit --no-fund'),
  );
}, 180_000);

afterAll(() => {
  for (const fixture of installed.values()) {
    fixture.remove();
  }
});

describe.each(['pnpm-workspace', 'npm-workspaces'])('the module trees of %s', (name) => {
  it('match the reviewed snapshots', () => {
    const root = (installed.get(name) as IInstalledFixture).dir;
    const workspace = discoverWorkspace(root);
    for (const project of workspace.projects) {
      const extraction = extract(root, project.config as string, project.role !== 'library');
      if (extraction.status === 'failed') {
        expect(`${project.name}: failed`).toMatchSnapshot();
        continue;
      }
      expect(summarize(buildModuleTree(project, extraction))).toMatchSnapshot();
    }
  }, 120_000);
});

/**
 * @summary Makes a module of a hand-made extraction.
 * @param {string} file The file.
 * @param {Partial<IModuleExtraction>} parts The exports and re-exports.
 * @returns {IModuleExtraction} The module.
 */
function module(file: string, parts: Partial<IModuleExtraction>): IModuleExtraction {
  return { file, kind: 'module-ts', exports: [], reexports: [], links: [], ...parts };
}

/**
 * @summary A project with a root entry point, for the hand-made extractions.
 * @type {IProjectInfo}
 */
const PROJECT: IProjectInfo = {
  name: '@fx/x',
  dir: '',
  role: 'library',
  roleSource: 'manifest',
  config: 'tsconfig.json',
  manifest: { exports: './src/index.ts' },
};

/**
 * @summary Makes a hand-made extraction.
 * @param {readonly IModuleExtraction[]} modules The modules.
 * @returns {IProjectExtraction} The extraction.
 */
function extraction(modules: readonly IModuleExtraction[]): IProjectExtraction {
  return {
    project: 'tsconfig.json',
    typescriptVersion: '6.0.0',
    status: 'documented',
    diagnostics: [],
    docProblems: [],
    modules,
    symbols: {},
    layout: {},
  };
}

describe('conflicts and cycles', () => {
  it('reports a name that two export * statements both export (R-04)', () => {
    const tree = buildModuleTree(
      PROJECT,
      extraction([
        module('src/index.ts', {
          exports: [{ name: 'a', target: 'src/a.ts:a', local: false }],
          reexports: [
            { specifier: './a.ts', file: 'src/a.ts', names: [], typeOnly: false },
            { specifier: './b.ts', file: 'src/b.ts', names: [], typeOnly: false },
          ],
        }),
        module('src/a.ts', {
          exports: [
            { name: 'a', target: 'src/a.ts:a', local: true },
            { name: 'same', target: 'src/a.ts:same', local: true },
          ],
        }),
        module('src/b.ts', { exports: [{ name: 'same', target: 'src/b.ts:same', local: true }] }),
      ]),
    );
    expect(tree.diagnostics).toEqual([
      expect.objectContaining({
        code: 'export-conflict',
        file: 'src/index.ts',
        message: expect.stringContaining('"same"'),
      }),
    ]);
  });

  it('reports a re-export cycle once', () => {
    const star = (file: string): IModuleExtraction['reexports'][number] => ({
      specifier: `./${file}`,
      file: `src/${file}`,
      names: [],
      typeOnly: false,
    });
    const tree = buildModuleTree(
      PROJECT,
      extraction([
        module('src/index.ts', { reexports: [star('a.ts')] }),
        module('src/a.ts', { reexports: [star('b.ts')] }),
        module('src/b.ts', { reexports: [star('a.ts')] }),
      ]),
    );
    expect(tree.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['reexport-cycle']);
  });
});
