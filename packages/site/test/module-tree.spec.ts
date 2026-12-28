/**
 * @fileoverview
 * @summary Tests of the module tree: the names, the way to a module, and the tree of a project with no entry points.
 * @author MathAid
 */

import type { IModuleRecord, IProjectModel, IViewNode } from '@tsdocurator/core/model';
import { describe, expect, it } from 'vitest';

import {
  moduleIds,
  moduleLabel,
  moduleTitle,
  moduleTrail,
  moduleTree,
} from '../src/module-tree/index.ts';

/**
 * @summary Makes a node.
 * @param {string} module The id of the module.
 * @param {readonly IViewNode[]} [children] The nodes under it. Default: `[]`.
 * @returns {IViewNode} The node.
 */
function node(module: string, children: readonly IViewNode[] = []): IViewNode {
  return { module, children };
}

/**
 * @summary Makes a project from its records and its views.
 * @param {'library' | 'application'} role The role.
 * @param {ReadonlyArray<Partial<IModuleRecord> & { id: string }>} records The modules.
 * @param {readonly IViewNode[]} imports The Imports view.
 * @param {readonly IViewNode[]} files The nodes under the folder of the project in the Files view.
 * @returns {IProjectModel} The project, with only the parts that the tree reads.
 */
function project(
  role: 'library' | 'application',
  records: ReadonlyArray<Partial<IModuleRecord> & Pick<IModuleRecord, 'id'>>,
  imports: readonly IViewNode[],
  files: readonly IViewNode[] = [],
): IProjectModel {
  return {
    info: { name: '@fx/a', dir: 'a', role },
    status: 'documented',
    tree: {
      modules: Object.fromEntries(
        records.map((record) => [
          record.id,
          { kind: 'barrel', name: record.id.split('/').at(-1), exports: [{}], ...record },
        ]),
      ),
      imports,
      files: node('@fx/a/', files),
    },
  } as unknown as IProjectModel;
}

describe('the modules of a library', () => {
  const keys = node('@fx/a/src/storage/keys/index.ts');
  const storage = node('@fx/a/src/storage/index.ts', [keys]);
  const flat = node('@fx/a/src/index.ts');
  const other = node('@fx/a/shared/index.ts');
  const root = node('@fx/a', [storage, flat, other]);
  const worker = node('@fx/a/worker');
  const library = project(
    'library',
    [
      { id: '@fx/a', importPath: '@fx/a', file: 'src/main.ts' },
      { id: '@fx/a/worker', importPath: '@fx/a/worker', file: 'src/worker.ts' },
      { id: storage.module, file: 'src/storage/index.ts' },
      { id: keys.module, file: 'src/storage/keys/index.ts' },
      { id: flat.module, file: 'src/index.ts' },
      { id: other.module, file: 'shared/index.ts' },
    ],
    [root, worker],
  );

  it('is the tree of the entry points', () => {
    expect(moduleTree(library)).toEqual([root, worker]);
    expect(moduleIds(moduleTree(library))).toEqual([
      '@fx/a',
      '@fx/a/worker',
      storage.module,
      flat.module,
      other.module,
      keys.module,
    ]);
  });

  it('names an entry point by its subpath, and a barrel by its folder', () => {
    expect([moduleLabel(library, root), moduleLabel(library, worker)]).toEqual(['.', 'worker']);
    expect(moduleLabel(library, storage, root)).toBe('storage');
    expect(moduleLabel(library, keys, storage)).toBe('keys');
    // A barrel in the folder of the module above it, and one out of that folder.
    expect(moduleLabel(library, flat, root)).toBe('index.ts');
    expect(moduleLabel(library, other, root)).toBe('shared');
    expect(moduleLabel(library, { ...storage, namespace: 'store' }, root)).toBe('store');
  });

  it('gives the complete name on the page of the module', () => {
    expect(moduleTitle(library, '@fx/a/worker')).toBe('@fx/a/worker');
    expect(moduleTitle(library, keys.module)).toBe('src/storage/keys');
    expect(moduleTitle(library, 'unknown')).toBe('unknown');
  });

  it('finds the way to a module', () => {
    expect(moduleTrail([root, worker], keys.module)).toEqual([root, storage, keys]);
    expect(moduleTrail([root, worker], 'unknown')).toEqual([]);
    expect(moduleTrail([root, worker], undefined)).toEqual([]);
  });

  it('has no modules when a library has no entry points', () => {
    expect(moduleTree(project('library', [], [], [flat]))).toEqual([]);
  });
});

describe('the modules of an application', () => {
  const index = node('@fx/a/src/routes/index.ts');
  const home = node('@fx/a/src/routes/home.ts');
  const greeter = node('@fx/a/src/services/greeter.ts');
  const silent = node('@fx/a/src/main.ts');
  const app = project(
    'application',
    [
      { id: '@fx/a/src/', kind: 'directory', exports: [] },
      { id: '@fx/a/src/routes/', kind: 'directory', exports: [] },
      { id: '@fx/a/src/services/', kind: 'directory', exports: [] },
      { id: '@fx/a/src/empty/', kind: 'directory', exports: [] },
      { id: index.module, file: 'src/routes/index.ts' },
      { id: home.module, kind: 'file', file: 'src/routes/home.ts' },
      { id: greeter.module, kind: 'file', file: 'src/services/greeter.ts' },
      { id: silent.module, kind: 'file', file: 'src/main.ts', exports: [] },
    ],
    [],
    [
      node('@fx/a/src/', [
        node('@fx/a/src/routes/', [index, home]),
        node('@fx/a/src/services/', [greeter]),
        node('@fx/a/src/empty/'),
        silent,
      ]),
    ],
  );

  it('is the tree of the folders, with a barrel in the place of its folder', () => {
    const tree = moduleTree(app);
    expect(tree).toEqual([{ ...index, children: [home] }, node('@fx/a/src/services/', [greeter])]);
    const [routes, services] = tree;
    expect(tree.map((each) => moduleLabel(app, each))).toEqual(['src/routes', 'src/services']);
    expect(moduleLabel(app, home, routes)).toBe('home.ts');
    expect(moduleLabel(app, greeter, services)).toBe('greeter.ts');
  });
});
