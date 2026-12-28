/**
 * @fileoverview
 * @summary The types of the live examples.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TExampleRuntime } from '@tsdocurator/core/model';

/**
 * @summary The packages of some example files.
 * @public
 */
export interface IPlaygroundEnvironment {
  /** The text of the `package.json`. */
  readonly manifest: string;
  /** Globs of the example files that use it, relative to the workspace root. Default: every example file. */
  readonly files?: readonly string[];
}

/**
 * @summary The options of the playground.
 * @public
 */
export interface IPlaygroundOptions {
  /** The address of the runner server: `wss:` or `https:`, or `ws:` or `http:` for a server on the computer of the reader. */
  readonly server: string;
  /** The address of the sandbox page, on another origin than the site. Its `web` examples have storage. Default: none, and the browser gives them no storage. */
  readonly sandbox?: string;
  /** The runtimes that a reader can choose, the first one selected. `web` runs in the page. Default: `["node", "web"]`. */
  readonly runtimes?: readonly string[];
  /** The packages of the examples. The first one that matches a file is used. A file with none uses the packages of the server. */
  readonly environments?: readonly IPlaygroundEnvironment[];
}

/**
 * @summary An environment in the site.
 * @internal
 */
export interface IPlannedEnvironment {
  /** The hash of the manifest, as the protocol writes it. */
  readonly hash: string;
  /** The output path of the manifest. */
  readonly path: string;
  /** The text of the manifest. */
  readonly text: string;
}

/**
 * @summary The playground of a site.
 * @internal
 */
export interface IPlaygroundPlan {
  /** The address of the runner server. */
  readonly server: string;
  /** The address of the sandbox page. */
  readonly sandbox?: string;
  /** The environments, in the order of the options. */
  readonly environments: readonly IPlannedEnvironment[];
  /** Returns the runtimes for an example with a runtime of the model. Empty when it cannot run. */
  readonly runtimesOf: (runtime: TExampleRuntime) => readonly string[];
  /** Returns the environment of an example file, or `undefined` for the packages of the server. */
  readonly environmentOf: (file: string) => IPlannedEnvironment | undefined;
}
