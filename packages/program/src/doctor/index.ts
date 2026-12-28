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

export { runDoctor } from './doctor.ts';
export type { IDoctorFinding, TDoctorCode } from './doctor.types.ts';
