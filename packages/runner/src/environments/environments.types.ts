/**
 * @fileoverview
 * @summary The types of the environments.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary An installed environment.
 * @public
 */
export interface IPreparedEnvironment {
  /** The folder with `node_modules`. */
  readonly folder: string;
  /** Whether it was ready before the call. */
  readonly cached: boolean;
}

/**
 * @summary The environments that the operator gave.
 * @public
 */
export interface IEnvironments {
  /** The hashes of the environments that are installed. */
  readonly ready: () => string[];
  /** The folder of an installed environment, or `undefined`. */
  readonly folderOf: (hash: string) => string | undefined;
  /** Installs an environment, or returns `undefined` when the operator did not give it. */
  readonly prepare: (hash: string) => Promise<IPreparedEnvironment> | undefined;
}
