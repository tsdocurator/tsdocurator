/**
 * @fileoverview
 * @summary The types of the doctor.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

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
