/**
 * @fileoverview
 * @summary The types of the program of a project.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ICompilerLayout, IProgramDiagnostic } from '@tsdocurator/core/model';
import type * as TS from 'typescript';

/**
 * @summary The program of one project and its compile errors.
 * @public
 */
export interface IProjectProgram {
  /** The program. */
  readonly program: TS.Program;
  /** The folder of the project config, as an absolute path. */
  readonly projectDir: string;
  /** The errors of the config and of the type check. Empty for a clean project. */
  readonly diagnostics: readonly IProgramDiagnostic[];
  /** The source and output folders of the config, relative to the project folder. */
  readonly layout: ICompilerLayout;
}
