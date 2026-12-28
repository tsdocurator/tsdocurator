/**
 * @fileoverview
 * @summary The `tsdoc.json` of a project: finds the file, reads it with its `extends`, and builds the tag registry.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { dirname, relative, resolve } from 'node:path';

import { createTagRegistry, readTsdocConfig } from '@tsdocurator/core/doctree';
import type * as TS from 'typescript';

import { resolveModule } from '../program.io.ts';
import { TsdocFileError } from './tsdoc.error.ts';
import { findTsdocFile } from './tsdoc.io.ts';
import type { IProjectTags, IProjectTagsOptions } from './tsdoc.types.ts';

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
      throw new TsdocFileError('the file does not exist.');
    }
    // TypeScript wants `/` in a file name. With `\`, a syntax error becomes an internal error.
    const { config, error } = ts.parseConfigFileTextToJson(path.replace(/\\/g, '/'), text);
    if (error !== undefined) {
      throw new TsdocFileError(ts.flattenDiagnosticMessageText(error.messageText, ' '));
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
      const found = resolveModule(dirname(path), entry);
      // With no file, the read of this name reports that it does not exist.
      return found === undefined ? entry : nameOf(found);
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
