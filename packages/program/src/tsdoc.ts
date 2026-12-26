/**
 * @fileoverview
 * @summary The `tsdoc.json` of a project: finds the file, reads it with its `extends`, and builds the tag registry.
 * @description
 * A `tsdoc.json` file defines the tags of a project that no standard defines. The file is
 * the one of TSDoc, so ESLint and API Extractor read it too.
 *
 * ```text
 *   packages/api/tsconfig.json     1. packages/api/tsdoc.json
 *                                  2. packages/tsdoc.json
 *                                  3. tsdoc.json                 (the workspace root: the last place)
 * ```
 *
 * The nearest file wins, and it does not merge with the files above it. To use the tags of
 * another file, name it in `extends`. An entry of `extends` is a relative path, or the path
 * of a file in a package, for example `@company/tsdoc/tsdoc.json`.
 *
 * @example
 * The registry of a project
 * ```ts
 * const tags = readProjectTags(ts, 'C:/work/packages/api', { root: 'C:/work' });
 * // tags.registry knows the tags of the nearest tsdoc.json
 * ```
 * @author MathAid
 */

import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

import {
  createTagRegistry,
  readTsdocConfig,
  type ITagDefinition,
  type TagRegistry,
} from '@tsdocurator/core/doctree';
import type { ITagFileProblem } from '@tsdocurator/core/model';
import type * as TS from 'typescript';

/**
 * @summary The name of the file with the tag definitions.
 * @type {string}
 * @constant {'tsdoc.json'} TSDOC_FILE The name that TSDoc gives it.
 */
export const TSDOC_FILE = 'tsdoc.json';

/**
 * @summary Where to look for the tags of a project.
 * @public
 */
export interface IProjectTagsOptions {
  /** The last folder to look in, usually the workspace root. Default: the project folder. */
  readonly root?: string;
  /** More tag definitions, from the plugins. They come after the tags of the file. */
  readonly definitions?: readonly ITagDefinition[];
}

/**
 * @summary The tags of a project.
 * @public
 */
export interface IProjectTags {
  /** The standard tags, the tags of the `tsdoc.json` file and the tags of the plugins. */
  readonly registry: TagRegistry;
  /** The path of the `tsdoc.json` file, when there is one. */
  readonly file?: string;
  /** The problems in the file, with paths relative to the project folder. */
  readonly problems: readonly ITagFileProblem[];
}

/**
 * @summary Finds the `tsdoc.json` that is nearest to a project folder.
 *
 * @description
 * It looks in the folder, then in each folder above it, and stops after `root`. When the
 * project folder is not inside `root`, it looks only in the project folder. So a file
 * outside the workspace never changes the docs.
 *
 * @example
 * A file at the root of a monorepo
 * ```ts
 * findTsdocFile('C:/work/packages/api', 'C:/work'); // 'C:\\work\\tsdoc.json'
 * ```
 * @example
 * No file
 * ```ts
 * findTsdocFile('C:/work/packages/api', 'C:/work'); // undefined
 * ```
 *
 * @param {string} projectDir The folder of the project config, as an absolute path.
 * @param {string} [root=projectDir] The last folder to look in.
 * @returns {string | undefined} The path of the file, or `undefined` when there is none.
 * @public
 */
export function findTsdocFile(projectDir: string, root: string = projectDir): string | undefined {
  const inside = relative(resolve(root), resolve(projectDir));
  const last = inside.startsWith('..') || isAbsolute(inside) ? resolve(projectDir) : resolve(root);
  for (let folder = resolve(projectDir); ; folder = dirname(folder)) {
    const path = join(folder, TSDOC_FILE);
    if (existsSync(path)) {
      return path;
    }
    if (folder === last || folder === dirname(folder)) {
      return undefined;
    }
  }
}

/**
 * @summary Reads the tags of a project: the standard tags, its `tsdoc.json` and the tags of plugins.
 *
 * @description
 * The function reads the file with the JSON reader of TypeScript, so comments and commas at
 * the end of a list are correct, as in a `tsconfig.json`. It follows `extends` from the
 * folder of the file that has the entry. A problem never throws. It goes to `problems`, and
 * the other tags of the file still work.
 *
 * @example
 * The registry for the extractor
 * ```ts
 * const { registry } = readProjectTags(ts, projectDir, { root });
 * extractProgram(ts, program, { projectDir, registry });
 * ```
 * @example
 * A tag of a plugin
 * ```ts
 * const definitions = plugins.flatMap((plugin) => plugin.hooks.tag?.definitions ?? []);
 * readProjectTags(ts, projectDir, { definitions }).registry.get('route');
 * ```
 *
 * @param {typeof TS} ts The TypeScript module of the project.
 * @param {string} projectDir The folder of the project config, as an absolute path.
 * @param {IProjectTagsOptions} [options={}] The last folder to look in, and the tags of plugins.
 * @returns {IProjectTags} The registry, the file and its problems.
 * @public
 */
export function readProjectTags(
  ts: typeof TS,
  projectDir: string,
  options: IProjectTagsOptions = {},
): IProjectTags {
  const file = findTsdocFile(projectDir, options.root);
  if (file === undefined) {
    const registry = createTagRegistry();
    options.definitions?.forEach((definition) => registry.define(definition));
    return { registry, problems: [] };
  }
  // Files are named relative to the project folder, so no absolute path gets into a message.
  const nameOf = (path: string): string => relative(projectDir, path).replace(/\\/g, '/');
  const read = (name: string): unknown => {
    const path = resolve(projectDir, name);
    const text = ts.sys.readFile(path);
    if (text === undefined) {
      throw new Error('the file does not exist.');
    }
    // TypeScript wants `/` in a file name. With `\`, a syntax error becomes an internal error.
    const { config, error } = ts.parseConfigFileTextToJson(path.replace(/\\/g, '/'), text);
    if (error !== undefined) {
      throw new Error(ts.flattenDiagnosticMessageText(error.messageText, ' '));
    }
    const parents = (config as Readonly<Record<string, unknown>> | undefined)?.['extends'];
    if (!Array.isArray(parents)) {
      return config;
    }
    const target = (entry: unknown): unknown => {
      if (typeof entry !== 'string') {
        return entry;
      }
      if (/^\.{1,2}\//.test(entry)) {
        return nameOf(resolve(dirname(path), entry));
      }
      try {
        return nameOf(createRequire(path).resolve(entry));
      } catch {
        return entry; // the read of this name then reports that it does not exist
      }
    };
    return { ...(config as object), extends: parents.map(target) };
  };
  let content: unknown;
  const problems: string[] = [];
  try {
    content = read(nameOf(file));
  } catch (error) {
    problems.push(`The tsdoc.json file cannot be read: ${(error as Error).message}`);
  }
  const tsdoc = content === undefined ? undefined : readTsdocConfig(content, read);
  const registry = createTagRegistry(tsdoc === undefined ? {} : { tsdoc });
  options.definitions?.forEach((definition) => registry.define(definition));
  return {
    registry,
    file,
    problems: [...problems, ...(tsdoc?.problems ?? [])].map((message) => ({
      file: nameOf(file),
      message,
    })),
  };
}
