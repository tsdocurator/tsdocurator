/**
 * @fileoverview
 * @summary What the commands share: where a command writes, and what it reads from the root.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join, relative, resolve } from 'node:path';
import { FRAMEWORKS } from '@tsdocurator/app';
import { isAppProject } from '@tsdocurator/workspace';
import { hasFiles, readText, startFolder } from '../cli.io.ts';
import type { ILoadedConfig } from '../config/config.types.ts';
import type { IBuildDefaults, IRootManifest } from './command.types.ts';

/**
 * @summary Reads the name and the version of the root `package.json` of a workspace, for a build.
 * @param {string} root The workspace root.
 * @returns {IBuildDefaults} The name and the version.
 */
export function rootManifest(root: string): IBuildDefaults {
  let manifest: IRootManifest = {};
  try {
    manifest = JSON.parse(readText(join(root, 'package.json'))) as IRootManifest;
  } catch {
    // A workspace with no root package.json gets the defaults.
  }
  return {
    ...(typeof manifest.name === 'string' && manifest.name !== '' ? { name: manifest.name } : {}),
    ...(typeof manifest.version === 'string' && manifest.version !== ''
      ? { version: manifest.version }
      : {}),
  };
}

/**
 * @summary Returns the output folder of the site.
 * @param {ILoadedConfig} loaded The config.
 * @param {string} [named] The folder of the command line, relative to the current folder.
 * @returns {string} The absolute path.
 */
export function outFolder(loaded: ILoadedConfig, named?: string): string {
  return named !== undefined
    ? resolve(named)
    : loaded.config.out !== undefined
      ? resolve(loaded.dir, loaded.config.out)
      : resolve('docs-out');
}

/**
 * @summary Finds a problem in the options of a framework project.
 * @param {string | undefined} app The folder of the project, or `undefined` for a static site.
 * @param {boolean} isNew `true` for `create-app`.
 * @param {string | undefined} framework The framework of the command line.
 * @returns {string | undefined} The message, or `undefined` when the options are good.
 */
export function appProblem(
  app: string | undefined,
  isNew: boolean,
  framework: string | undefined,
): string | undefined {
  if (app === undefined) {
    return undefined;
  }
  if (isNew && !FRAMEWORKS.some((each) => each === framework)) {
    return `${framework === undefined ? 'create-app needs a framework' : `There is no template for "${framework}"`}. Use --framework with one of: ${FRAMEWORKS.join(', ')}.`;
  }
  if (isNew && hasFiles(app)) {
    return `The folder ${app} has files. Name a folder that is empty, or not there yet.`;
  }
  return isNew || isAppProject(app)
    ? undefined
    : `${app} is not a framework project of tsdocurator. Make one with "tsdocurator create-app".`;
}

/**
 * @summary Returns a folder as the user can write it after `cd`.
 * @param {string} folder The absolute path.
 * @returns {string} The path from the folder where the user started the command.
 */
export function shownPath(folder: string): string {
  return relative(startFolder(), folder) || '.';
}
