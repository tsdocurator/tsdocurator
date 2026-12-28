/**
 * @fileoverview
 * @summary The types of the output folder.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The options of {@linkcode writeSite}.
 * @public
 */
export interface IWriteOptions {
  /** The folders that this build replaces, relative to the output folder: their other files go away. Default: none. */
  readonly replace?: readonly string[];
  /** The files to copy as they are: by path in the folder, the absolute path of the source. */
  readonly copies?: ReadonlyMap<string, string>;
}

/**
 * @summary Why {@linkcode writeSite} does not write to a folder.
 *
 * | Kind             | Meaning                                             |
 * | ---------------- | --------------------------------------------------- |
 * | `foreign-files`  | The folder has files that tsdocurator did not make  |
 * | `outside-path`   | The path of a file goes out of the folder           |
 * @public
 */
export type TOutputProblem = 'foreign-files' | 'outside-path';
