/**
 * @fileoverview
 * @summary The types of the command `releases`.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IDiscoverOptions } from '@tsdocurator/workspace';

import type { IOutput } from '../cli.types.ts';
import type { ILoadedConfig } from '../config/config.types.ts';

/**
 * @summary What the command needs from the command line and the config.
 * @internal
 */
export interface IReleasesCommand {
  /** The root folder of the workspace. */
  readonly root: string;
  /** The config. */
  readonly loaded: ILoadedConfig;
  /** The options of the workspace discovery. */
  readonly discovery: IDiscoverOptions;
  /** The folder of the pages: the output folder of a static site, or the folder of the data in a framework project. */
  readonly out: string;
  /** The framework project that gets the docs. Default: none, and `out` is a static site. */
  readonly app?: string;
  /** Replaces the generated files of the framework project that the user changed. */
  readonly isForced: boolean;
  /** The title of the site. */
  readonly title?: string;
  /** `true` to write the list as JSON. */
  readonly isJson: boolean;
  /** Arguments of `tsdocurator build` that the user gave, such as `--typescript`. */
  readonly args: readonly string[];
  /** The streams. */
  readonly output: IOutput;
}
