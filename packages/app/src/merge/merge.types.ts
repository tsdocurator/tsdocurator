/**
 * @fileoverview
 * @summary The types of the merge of two changes.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The result of {@linkcode mergeLines}.
 * @internal
 */
export interface IMergedLines {
  /** The text. */
  readonly text: string;
  /** The number of conflicts. */
  readonly conflicts: number;
}

/**
 * @summary A value of a JSON file that both sides changed.
 * @internal
 */
export interface IJsonConflict {
  /** The keys that lead to the value, with a dot between them, such as `devDependencies.vite`. */
  readonly path: string;
  /** The value of the user as JSON, which stays. `undefined` when the user removed the key. */
  readonly ours?: string;
  /** The value of the template as JSON. `undefined` when the template does not have the key. */
  readonly theirs?: string;
}

/**
 * @summary The result of {@linkcode mergeJson}.
 * @internal
 */
export interface IMergedJson {
  /** The text. */
  readonly text: string;
  /** The values that both sides changed. */
  readonly conflicts: readonly IJsonConflict[];
}
