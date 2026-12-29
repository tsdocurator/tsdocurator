/**
 * @fileoverview
 * @summary Checks projects before a build and explains each problem: the library part of `tsdocurator doctor`.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { dirname } from 'node:path';

import { SEVERITY } from '@tsdocurator/core/model';
import type { IProjectRequest } from '../extract-project/extract-project.types.ts';
import { realPath } from '../program.io.ts';
import { createProjectProgram } from '../program.ts';
import { loadTypeScript, TypeScriptLoadError } from '../typescript/index.ts';
import type { IDoctorFinding, TDoctorCode } from './doctor.types.ts';

/**
 * @summary Checks each project and returns one finding for each.
 *
 * @description
 * For each request, the function loads the TypeScript as `extractProject` does, and makes the
 * program. It reports the first problem that stops the extraction, with a message that says what to
 * change. With no problem, it reports `ok` with the TypeScript version and the number of source
 * files. It does not read symbols, so it is faster than an extraction.
 *
 * @example
 * Example 1: A project that uses only TypeScript 7
 * ```ts
 * runDoctor([{ config, typescript: '@typescript/native' }])[0]?.code; // 'no-compiler-api'
 * ```
 *
 * @example
 * Example 2: A project with compile errors
 * ```ts
 * runDoctor([{ config: 'packages/broken/tsconfig.json' }])[0]?.message;
 * // '1 compile error. tsdocurator skips the project until it builds. First error: src/index.ts:4:9 TS2322 ...'
 * ```
 *
 * @param {readonly IProjectRequest[]} requests The projects.
 * @returns {IDoctorFinding[]} One finding for each request, in order.
 *
 * @public
 */
export function runDoctor(requests: readonly IProjectRequest[]): IDoctorFinding[] {
  return requests.map((request) => {
    // The real path, so the project folder matches the file names that TypeScript reports.
    const config = realPath(request.config);
    const project = request.config;
    let loaded;
    try {
      loaded = loadTypeScript({
        from: request.typescriptFrom ?? dirname(config),
        ...(request.typescript === undefined ? {} : { typescript: request.typescript }),
      });
    } catch (error) {
      if (!(error instanceof TypeScriptLoadError)) {
        throw error;
      }
      const code: TDoctorCode = error.code === 'not-found' ? 'no-typescript' : 'no-compiler-api';
      return { project, code, severity: SEVERITY.ERROR, message: error.message };
    }
    const { program, diagnostics } = createProjectProgram(loaded.ts, config);
    const first = diagnostics[0];
    if (first !== undefined) {
      const place =
        first.source === undefined
          ? ''
          : `${first.source.file}:${first.source.line}:${first.source.column} `;
      const count =
        diagnostics.length === 1 ? '1 compile error' : `${diagnostics.length} compile errors`;
      return {
        project,
        code: 'compile-errors',
        severity: SEVERITY.ERROR,
        message: `${count}. tsdocurator skips the project until it builds. First error: ${place}TS${first.code} ${first.message}`,
      };
    }
    const files = program.getSourceFiles().filter((file) => !file.isDeclarationFile).length;
    return {
      project,
      code: 'ok',
      severity: 'ok',
      message: `Ready: TypeScript ${loaded.version}, ${files} source files.`,
    };
  });
}
