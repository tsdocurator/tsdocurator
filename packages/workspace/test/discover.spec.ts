/**
 * @fileoverview
 * @summary Tests of workspace globs, the built-in workspace hooks, plugins and roles.
 * @author MathAid
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { definePlugin } from '@tsdocurator/core/plugin';
import { describe, expect, it } from 'vitest';

import {
  discoverWorkspace,
  expandWorkspaceGlobs,
  globToRegExp,
  readPnpmPackages,
} from '../src/index.ts';
import { FIXTURES_DIR } from './helpers.ts';

/**
 * @summary Makes a temporary folder with files, runs a test with it, and removes it.
 * @param {Readonly<Record<string, string>>} files File path to text.
 * @param {(root: string) => void} test The test.
 */
function withFiles(files: Readonly<Record<string, string>>, test: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'tsdocurator-discover-'));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(root, path, '..'), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    test(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe('a framework project of tsdocurator', () => {
  /** The files of a workspace with one package and one framework project. */
  const files = {
    'package.json': '{ "name": "root", "private": true, "workspaces": ["*"] }',
    'core/package.json': '{ "name": "core" }',
    'docs-app/package.json': '{ "name": "docs-app" }',
    'docs-app/.tsdocurator/app.json': '{}',
  };

  it('is not a project of the docs that it shows', () => {
    withFiles(files, (root) => {
      const names = discoverWorkspace(root).projects.map((project) => project.name);
      expect(names).toContain('core');
      expect(names).not.toContain('docs-app');
    });
  });

  it('can be the root of a workspace', () => {
    withFiles({ ...files, '.tsdocurator/app.json': '{}' }, (root) => {
      expect(discoverWorkspace(root).projects.map((project) => project.name)).toContain('core');
    });
  });
});

describe('globs', () => {
  it.each([
    ['packages/*', 'packages/core', true],
    ['packages/*', 'packages/core/sub', false],
    ['./packages/*/', 'packages/core', true],
    ['**/fixtures/**', 'a/fixtures/b', true],
    ['**/fixtures/**', 'fixtures/b', true],
    ['apps/**', 'apps/web/admin', true],
    ['lib-?', 'lib-a', true],
    ['lib-?', 'lib-ab', false],
  ])('%s matches %s: %s', (glob, path, expected) => {
    expect(globToRegExp(glob).test(path)).toBe(expected);
  });

  it('reads the packages of pnpm-workspace.yaml in both forms', () => {
    expect(readPnpmPackages("packages:\n  - 'packages/*'\n  - apps/*  # apps\nother: 1\n")).toEqual(
      ['packages/*', 'apps/*'],
    );
    expect(readPnpmPackages('packages: [\'a/*\', "!**/test/**"]')).toEqual(['a/*', '!**/test/**']);
    expect(readPnpmPackages('catalog:\n  a: 1\n')).toEqual([]);
  });

  it('expands globs to folders with a package.json, without excluded folders', () => {
    expect(
      expandWorkspaceGlobs(join(FIXTURES_DIR, 'pnpm-workspace'), [
        'packages/*',
        '!packages/lib-broken',
      ]),
    ).toEqual([
      'packages/lib-barrels',
      'packages/lib-flat',
      'packages/lib-js',
      'packages/lib-links',
    ]);
  });
});

describe('discoverWorkspace on the fixtures', () => {
  it.each([
    ['pnpm-workspace', 'pnpm', 6],
    ['npm-workspaces', 'npm', 2],
    ['yarn-classic', 'yarn-classic', 2],
    ['yarn-berry-pnp', 'yarn-berry', 2],
    ['yarn-berry-node-modules', 'yarn-berry', 2],
    ['bun-workspaces', 'bun', 2],
  ])('%s is a %s workspace with %i projects', (fixture, manager, count) => {
    const workspace = discoverWorkspace(join(FIXTURES_DIR, fixture));
    expect(workspace.manager).toBe(manager);
    expect(workspace.projects).toHaveLength(count);
    expect(workspace.projects.every((project) => project.config !== undefined)).toBe(true);
  });

  it('gives roles by folder and keeps the config of each project', () => {
    const workspace = discoverWorkspace(join(FIXTURES_DIR, 'pnpm-workspace'));
    expect(
      workspace.projects.map((project) => [
        project.name,
        project.dir,
        project.role,
        project.roleSource,
        project.config,
      ]),
    ).toEqual([
      ['@fx/web-app', 'apps/web-app', 'application', 'folder', 'apps/web-app/tsconfig.json'],
      [
        '@fx/lib-barrels',
        'packages/lib-barrels',
        'library',
        'folder',
        'packages/lib-barrels/tsconfig.json',
      ],
      [
        '@fx/lib-broken',
        'packages/lib-broken',
        'library',
        'folder',
        'packages/lib-broken/tsconfig.json',
      ],
      ['@fx/lib-flat', 'packages/lib-flat', 'library', 'folder', 'packages/lib-flat/tsconfig.json'],
      ['@fx/lib-js', 'packages/lib-js', 'library', 'folder', 'packages/lib-js/jsconfig.json'],
      [
        '@fx/lib-links',
        'packages/lib-links',
        'library',
        'folder',
        'packages/lib-links/tsconfig.json',
      ],
    ]);
    expect(workspace.projects[1]?.manifest.version).toBe('1.2.0');
  });

  it("warns about Yarn Plug'n'Play and not about node-modules", () => {
    const codes = (fixture: string): string[] =>
      discoverWorkspace(join(FIXTURES_DIR, fixture)).diagnostics.map(
        (diagnostic) => diagnostic.code,
      );
    expect(codes('yarn-berry-pnp')).toEqual(['pnp-resolution']);
    expect(codes('yarn-berry-node-modules')).toEqual([]);
  });
});

describe('discoverWorkspace on other layouts', () => {
  it('reads one package at the root, with a role from its manifest', () => {
    withFiles(
      { 'package.json': '{ "name": "cli", "bin": "cli.js" }', 'tsconfig.json': '{}' },
      (root) => {
        const workspace = discoverWorkspace(root);
        expect(workspace.manager).toBe('none');
        expect(
          workspace.projects.map((project) => [
            project.name,
            project.dir,
            project.role,
            project.roleSource,
            project.config,
          ]),
        ).toEqual([['cli', '', 'tool', 'manifest', 'tsconfig.json']]);
      },
    );
  });

  it('reads TypeScript project references, and finds a config in a parent folder', () => {
    withFiles(
      {
        'tsconfig.json': '{ "references": [{ "path": "./a" }, { "path": "b/tsconfig.json" }] }',
        'a/package.json': '{ "name": "a", "private": true }',
        'a/tsconfig.json': '{}',
        'b/package.json': '{ "name": "b", "main": "index.js" }',
      },
      (root) => {
        const workspace = discoverWorkspace(root);
        expect(workspace.manager).toBe('typescript');
        expect(
          workspace.projects.map((project) => [project.name, project.role, project.config]),
        ).toEqual([
          ['a', 'application', 'a/tsconfig.json'],
          ['b', 'library', 'tsconfig.json'],
        ]);
      },
    );
  });

  it('reports a project with no config, and a folder with a bad package.json', () => {
    withFiles(
      { 'pnpm-workspace.yaml': 'packages:\n  - libs/*\n', 'libs/a/package.json': '{ bad' },
      (root) => {
        const workspace = discoverWorkspace(root);
        expect(workspace.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
          'no-manifest',
          'no-config',
        ]);
        expect(workspace.projects[0]).toMatchObject({
          name: 'a',
          role: 'library',
          roleSource: 'folder',
        });
      },
    );
  });

  it('asks a plugin first, and applies the plugin roles and the config roles', () => {
    const nx = definePlugin({
      name: 'nx',
      schemaVersion: '0.1.0',
      hooks: {
        workspace: {
          detect: () => ({
            manager: 'nx',
            patterns: ['packages/*', 'apps/*'],
            roles: { 'packages/lib-js': 'tool' },
          }),
        },
      },
    });
    const workspace = discoverWorkspace(join(FIXTURES_DIR, 'pnpm-workspace'), {
      plugins: [nx],
      roles: { 'packages/lib-flat': 'ignored' },
    });
    expect(workspace.manager).toBe('nx');
    const roles = Object.fromEntries(
      workspace.projects.map((project) => [project.dir, `${project.role}/${project.roleSource}`]),
    );
    expect(roles).toMatchObject({
      'packages/lib-js': 'tool/plugin',
      'packages/lib-flat': 'ignored/config',
      'apps/web-app': 'application/folder',
    });
  });
});
