/**
 * @fileoverview
 * @summary The types of the upgrade of a framework project.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary What happened to one file of a project.
 * @public
 */
export interface IUpgradedFile {
  /** The path, relative to the project. */
  readonly path: string;
  /** What happened. The table of `upgrade.ts` explains each value. */
  readonly state: 'updated' | 'merged' | 'added' | 'removed' | 'kept' | 'conflict';
  /** What the user must know or do, for `kept` and `conflict`. */
  readonly notes: readonly string[];
}

/**
 * @summary A file of the project, with the text that it gets.
 */
export interface IFileChange extends IUpgradedFile {
  /** The new text. `null` removes the file, and `undefined` leaves it as it is. */
  readonly text?: string | null;
}
