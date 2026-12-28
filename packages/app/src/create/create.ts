/**
 * @fileoverview
 * @summary Writes a new framework project from a template (`template.ts`).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

import { APP_FILE } from '@tsdocurator/workspace';

import { appRecordText, templateFiles, type TFramework } from '../template/index.ts';

/**
 * @summary The options of {@linkcode createApp}.
 * @public
 */
export interface ICreateAppOptions {
  /** The folder of the new project. It must be empty, or not there. */
  readonly app: string;
  /** The root of the workspace that the docs come from. */
  readonly root: string;
  /** The framework. */
  readonly framework: TFramework;
  /** The title of the docs. */
  readonly title: string;
}

/**
 * @summary Makes a package name from a folder name.
 * @param {string} name The folder name.
 * @returns {string} A name that npm accepts.
 */
function packageName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[._-]+/, '') || 'docs-app'
  );
}

/**
 * @summary Writes a new framework project.
 *
 * @description
 * The project has every file except the generated zone, which `writeZone` writes. The function
 * never writes into a folder that has files.
 *
 * @example
 * Example 1: A Vue project beside the packages
 * ```ts
 * createApp({ app: '/repo/docs-app', root: '/repo', framework: 'vue', title: 'Queues' });
 * ```
 *
 * @example
 * Example 2: Every framework that has a template
 * ```ts
 * for (const framework of FRAMEWORKS) {
 *   createApp({ app: `/tmp/${framework}`, root: '/repo', framework, title: 'Queues' });
 * }
 * ```
 *
 * @param {ICreateAppOptions} options The folder, the workspace, the framework and the title.
 * @returns {string[]} The paths of the files, relative to the project.
 *
 * @throws {Error} When the folder has files.
 *
 * @public
 */
export function createApp(options: ICreateAppOptions): string[] {
  const { framework, title } = options;
  const app = resolve(options.app);
  if (existsSync(app) && readdirSync(app).length > 0) {
    throw new Error(`The folder ${app} has files. Name a folder that is empty, or not there yet.`);
  }
  const values = {
    title,
    name: packageName(basename(app)),
    root: relative(app, resolve(options.root)).split(sep).join('/') || '.',
  };
  const files = templateFiles(framework, values);
  const record = appRecordText({ framework, values, files: Object.fromEntries(files) });
  for (const [path, text] of [...files, [APP_FILE, record] as const]) {
    const target = join(app, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  return [...files.keys()];
}
