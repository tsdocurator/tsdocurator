/**
 * @fileoverview
 * @summary Writes a new framework project from a template (`template.ts`).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { basename, join, relative, resolve, sep } from 'node:path';
import { APP_FILE } from '@tsdocurator/workspace';
import { writeTextFile } from '../app.io.ts';
import { appRecordText, templateFiles } from '../template/index.ts';
import { AppFolderError } from './create.error.ts';
import { isFolderInUse } from './create.io.ts';
import type { ICreateAppOptions } from './create.types.ts';
import { packageName } from './create.utils.ts';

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
 * @throws {AppFolderError} When the folder has files.
 *
 * @public
 */
export function createApp(options: ICreateAppOptions): string[] {
  const { framework, title } = options;
  const app = resolve(options.app);
  if (isFolderInUse(app)) {
    throw new AppFolderError(app);
  }
  const values = {
    title,
    name: packageName(basename(app)),
    root: relative(app, resolve(options.root)).split(sep).join('/') || '.',
  };
  const files = templateFiles(framework, values);
  const record = appRecordText({ framework, values, files: Object.fromEntries(files) });
  for (const [path, text] of [...files, [APP_FILE, record] as const]) {
    writeTextFile(join(app, path), text);
  }
  return [...files.keys()];
}
