/**
 * @fileoverview
 * @summary The error of the output folder.
 * @description
 * The error has a `code`, so a caller does not need the message.
 * @author MathAid
 */

import type { TOutputProblem } from './write.types.ts';

/**
 * @summary An output folder that {@linkcode writeSite} refuses. It writes nothing then.
 * @public
 */
export class OutputFolderError extends Error {
  /** The name of the class: `OutputFolderError`. */
  override readonly name = 'OutputFolderError';

  /** What is wrong. */
  readonly code: TOutputProblem;

  /** The folder, or the path that goes out of it. */
  readonly path: string;

  /**
   * @summary Makes the error.
   * @param {TOutputProblem} code What is wrong.
   * @param {string} path The folder, or the path that goes out of it.
   */
  constructor(code: TOutputProblem, path: string) {
    super(
      code === 'foreign-files'
        ? `The folder ${path} has files that tsdocurator did not make. Use an empty folder, or remove the files.`
        : `The path ${path} is outside the output folder.`,
    );
    this.code = code;
    this.path = path;
  }
}
