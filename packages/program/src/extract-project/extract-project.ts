/**
 * @fileoverview
 * @summary Extracts one project: load its TypeScript, make its program, check it, read it.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { existsSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import type { ITagDefinition } from '@tsdocurator/core/doctree';
import { extractProgram } from '@tsdocurator/core/extractor';
import type { IProjectExtraction } from '@tsdocurator/core/model';

import { createProjectProgram } from '../program.ts';
import { readProjectTags } from '../tsdoc/index.ts';
import { loadTypeScript, TypeScriptLoadError } from '../typescript/index.ts';

/**
 * @summary What to extract: one project and its options.
 * @public
 */
export interface IProjectRequest {
  /** The path of the `tsconfig.json` or `jsconfig.json` of the project. */
  readonly config: string;
  /** A package name or path of the TypeScript to use. Default: the project's own `typescript`. */
  readonly typescript?: string;
  /** The folder that `typescript` resolves from. Default: the project folder. */
  readonly typescriptFrom?: string;
  /** Also read the top-level declarations that no module exports, for an application. Default: `false`. */
  readonly includeNonExported?: boolean;
  /** The last folder to look in for a `tsdoc.json`, usually the workspace root. Default: the project folder. */
  readonly root?: string;
  /** The tag definitions of plugins. They are added to the tags of the `tsdoc.json`. */
  readonly tags?: readonly ITagDefinition[];
}

/**
 * @summary The real path of a file or a folder, so it matches the file names that TypeScript reports.
 * @param {string} path The path, relative to the working folder or absolute.
 * @returns {string} The real path, or the absolute path when nothing is there.
 */
function realPath(path: string): string {
  const absolute = resolve(path);
  return existsSync(absolute) ? realpathSync.native(absolute) : absolute;
}

/**
 * @summary Extracts one project and never throws for a problem of the project.
 *
 * @description
 * The function loads the TypeScript of the project, makes the program of its config, and
 * collects the compile errors. With no errors, it reads the modules and symbols with
 * `extractProgram`. The result has the status `documented`. With errors, or when no
 * usable TypeScript loads, the result has the status `failed` and no modules or symbols.
 * A TypeScript load problem has the code `0`.
 *
 * The program is not kept after the call, so memory is free for the next project.
 *
 * @example
 * Example 1: A library with the project's own TypeScript
 * ```ts
 * extractProject({ config: '/repo/packages/core/tsconfig.json' });
 * ```
 *
 * @example
 * Example 2: An application with a TypeScript that the config names
 * ```ts
 * extractProject({
 *   config: '/repo/apps/web/tsconfig.json',
 *   typescript: '@typescript/typescript6',
 *   typescriptFrom: '/repo',
 *   includeNonExported: true,
 * });
 * ```
 *
 * @param {IProjectRequest} request The project and its options.
 * @returns {IProjectExtraction} The extraction, `documented` or `failed`.
 *
 * @public
 */
export function extractProject(request: IProjectRequest): IProjectExtraction {
  // The real path, so the project folder matches the file names that TypeScript reports.
  const config = realPath(request.config);
  const projectDir = dirname(config);
  const empty = { modules: [], symbols: {}, docProblems: [], layout: {} };
  let loaded;
  try {
    loaded = loadTypeScript({
      from: request.typescriptFrom ?? projectDir,
      ...(request.typescript === undefined ? {} : { typescript: request.typescript }),
    });
  } catch (error) {
    if (!(error instanceof TypeScriptLoadError)) {
      throw error;
    }
    return {
      project: request.config,
      typescriptVersion: error.version ?? 'none',
      status: 'failed',
      diagnostics: [{ code: 0, message: error.message }],
      ...empty,
    };
  }
  const { program, diagnostics, layout } = createProjectProgram(loaded.ts, config);
  if (diagnostics.length > 0) {
    return {
      project: request.config,
      typescriptVersion: loaded.version,
      status: 'failed',
      diagnostics,
      ...empty,
      layout,
    };
  }
  const tags = readProjectTags(loaded.ts, projectDir, {
    ...(request.root === undefined ? {} : { root: realPath(request.root) }),
    ...(request.tags === undefined ? {} : { definitions: request.tags }),
  });
  const contents = extractProgram(loaded.ts, program, {
    projectDir,
    registry: tags.registry,
    includeNonExported: request.includeNonExported === true,
  });
  return {
    project: request.config,
    typescriptVersion: loaded.version,
    status: 'documented',
    diagnostics: [],
    ...contents,
    ...(tags.problems.length === 0 ? {} : { tagProblems: tags.problems }),
    layout,
  };
}
