/**
 * @fileoverview
 * @summary The exit test of milestone M3 for WebKrnl: the module tree of each WebKrnl package matches a reviewed snapshot.
 * @description
 * Set `WEBKRNL_DIR` to a WebKrnl checkout with its dependencies installed, at the commit
 * that the CI job `webkrnl` uses. The test discovers the workspace, extracts its one root
 * `tsconfig.json` once, and builds the tree of each of the 20 packages from it. Without
 * `WEBKRNL_DIR`, the test is skipped.
 * @author MathAid
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { extractProject } from '@tsdocurator/program';
import { describe, expect, it } from 'vitest';

import { buildModuleTree, discoverWorkspace } from '../src/index.ts';
import { summarize } from './helpers.ts';

/**
 * @summary The folder of the WebKrnl checkout, from the `WEBKRNL_DIR` variable.
 * @type {string | undefined}
 */
const WEBKRNL_DIR = process.env['WEBKRNL_DIR'];

/**
 * @summary `true` when the checkout is there with its dependencies.
 * @type {boolean}
 */
const READY =
  WEBKRNL_DIR !== undefined && existsSync(join(WEBKRNL_DIR, 'node_modules', 'typescript'));

describe.skipIf(!READY)('the WebKrnl workspace (WEBKRNL_DIR)', () => {
  it('has 20 libraries that share the root config, and their trees match the reviewed snapshots', () => {
    const root = WEBKRNL_DIR as string;
    const workspace = discoverWorkspace(root);
    expect(workspace.manager).toBe('pnpm');
    expect(workspace.diagnostics).toEqual([]);
    expect(workspace.projects).toHaveLength(20);
    expect(new Set(workspace.projects.map((project) => project.config))).toEqual(
      new Set(['tsconfig.json']),
    );
    const extraction = extractProject({ config: join(root, 'tsconfig.json') });
    expect(extraction.status).toBe('documented');
    for (const project of workspace.projects) {
      expect(project.role).toBe('library');
      const tree = buildModuleTree(project, extraction);
      expect(tree.diagnostics).toEqual([]);
      expect(summarize(tree)).toMatchSnapshot(project.name);
    }
  }, 300_000);
});
