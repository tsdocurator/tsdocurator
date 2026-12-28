/**
 * @fileoverview
 * @summary Checks projects before a build and explains each problem: the library part of `tsdocurator doctor`.
 * @description
 * {@linkcode runDoctor} checks each project for the problems that stop its extraction, and
 * says what to change. In milestone M2 it checks:
 *
 * | Code              | Problem                                                     | Risk |
 * | ----------------- | ----------------------------------------------------------- | ---- |
 * | `no-typescript`   | No TypeScript resolves from the project                     |      |
 * | `no-compiler-api` | The TypeScript has no compiler API (TypeScript 7 only)      | R-53 |
 * | `compile-errors`  | The project has compile errors, so tsdocurator skips it        | R-57 |
 * | `ok`              | The project is ready                                        |      |
 *
 * The `tsdocurator doctor` command of the CLI package prints this report. Milestone M3 adds
 * the check of entry points that do not map back to source (R-55).
 *
 * @example
 * Check two projects
 * ```ts
 * for (const finding of runDoctor([{ config: 'packages/a/tsconfig.json' }, { config: 'apps/web/tsconfig.json' }])) {
 *   console.log(finding.severity, finding.project, finding.message);
 * }
 * ```
 * @author MathAid
 */

import { existsSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import type { IProjectRequest } from './extract-project.ts';
import { createProjectProgram } from './program.ts';
import { TypeScriptLoadError, loadTypeScript } from './typescript.ts';

/**
 * @summary The code of a doctor finding.
 * @public
 */
export type TDoctorCode = 'ok' | 'no-typescript' | 'no-compiler-api' | 'compile-errors';

/**
 * @summary One result of the doctor for one project.
 * @public
 */
export interface IDoctorFinding {
  /** The path of the project config, as the request gave it. */
  readonly project: string;
  /** The kind of finding. */
  readonly code: TDoctorCode;
  /** `ok` when the project is ready, `error` when tsdocurator cannot document it. */
  readonly severity: 'ok' | 'error';
  /** What the doctor found and what to change, for the user. */
  readonly message: string;
}

/**
 * @summary Checks each project and returns one finding for each.
 *
 * @description
 * For each request, the function loads the TypeScript as `extractProject` would and
 * makes the program. It reports the first problem that stops the extraction, with a
 * message that says what to change, or `ok` with the TypeScript version and the number
 * of source files. It does not read symbols, so it is faster than an extraction.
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
    const config = existsSync(resolve(request.config))
      ? realpathSync.native(resolve(request.config))
      : resolve(request.config);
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
      return { project, code, severity: 'error', message: error.message };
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
        severity: 'error',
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
