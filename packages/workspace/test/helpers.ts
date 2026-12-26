/**
 * @fileoverview
 * @summary Helpers for the workspace tests: fixture paths, installed copies, extractions and tree summaries.
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IModuleTree, IProjectExtraction, IViewNode } from '@tsdocurator/core/model';
import { extractProject } from '@tsdocurator/program';

/**
 * @summary The folder of the workspace package.
 * @type {string}
 */
export const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @summary The folder of the fixtures of the repository.
 * @type {string}
 */
export const FIXTURES_DIR = join(PACKAGE_DIR, '..', '..', 'fixtures');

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
 * @summary Copies a fixture to a temporary folder and installs it with a package manager.
 * @param {string} name The name of the fixture folder.
 * @param {string} install The install command, for example `pnpm install --offline`.
 * @returns {IInstalledFixture} The folder of the copy and a function that removes it.
 * @throws {Error} When the install fails.
 */
export function installedFixture(name: string, install: string): IInstalledFixture {
  const parent = mkdtempSync(join(tmpdir(), 'tsdocurator-workspace-'));
  const dir = join(parent, name);
  cpSync(join(FIXTURES_DIR, name), dir, { recursive: true });
  const result = spawnSync(install, { cwd: dir, shell: true, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`"${install}" failed in ${dir}:\n${result.stdout}${result.stderr}`);
  }
  return { dir, remove: () => rmSync(parent, { recursive: true, force: true }) };
}

/**
 * @summary Extracts the config of a project, with the TypeScript of the tests.
 * @param {string} root The workspace root.
 * @param {string} config The config path, relative to the root.
 * @param {boolean} includeNonExported Read declarations that no module exports.
 * @returns {IProjectExtraction} The extraction.
 */
export function extract(
  root: string,
  config: string,
  includeNonExported: boolean,
): IProjectExtraction {
  return extractProject({
    config: join(root, config),
    typescriptFrom: TYPESCRIPT_FROM,
    includeNonExported,
  });
}

/**
 * @summary Writes a module tree as text, for a snapshot that a person can review.
 * @description
 * The text has the Imports view, the Files view (with the visibility of each module),
 * the page of each symbol, and the problems. It has no source ranges or doc comments.
 * @param {IModuleTree} tree The module tree.
 * @returns {string} The summary.
 */
export function summarize(tree: IModuleTree): string {
  const lines: string[] = [`project ${tree.project}`, 'imports:'];
  const view = (node: IViewNode, depth: number): void => {
    const module = tree.modules[node.module];
    const label =
      module?.kind === 'entry'
        ? `${module.importPath} (${module.file})`
        : (module?.file ?? node.module);
    const namespace = node.namespace === undefined ? '' : ` as ${node.namespace}`;
    lines.push(`${'  '.repeat(depth)}${module?.kind} ${label}${namespace}`);
    for (const child of node.children) {
      view(child, depth + 1);
    }
  };
  for (const node of tree.imports) {
    view(node, 1);
  }
  lines.push('files:');
  const files = (node: IViewNode, depth: number): void => {
    const module = tree.modules[node.module];
    lines.push(`${'  '.repeat(depth)}${module?.kind} ${module?.name} [${module?.visibility}]`);
    for (const child of node.children) {
      files(child, depth + 1);
    }
  };
  files(tree.files, 1);
  lines.push('canonical:');
  for (const [id, place] of Object.entries(tree.canonical).sort(([a], [b]) => a.localeCompare(b))) {
    const also = place.alsoExportedFrom.map((item) => `${item.module} ${item.name}`).join(', ');
    lines.push(
      `  ${id} -> ${place.module} ${place.name} (${place.reason})${also === '' ? '' : ` also: ${also}`}`,
    );
  }
  lines.push('diagnostics:');
  for (const diagnostic of tree.diagnostics) {
    lines.push(`  ${diagnostic.code} ${diagnostic.file ?? ''} ${diagnostic.message}`);
  }
  return lines.join('\n');
}
