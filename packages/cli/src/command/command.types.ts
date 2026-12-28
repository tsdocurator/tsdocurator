/**
 * @fileoverview
 * @summary The types that the commands share.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IDiscoverOptions } from '@tsdocurator/workspace';

import type { IOutput } from '../cli.types.ts';
import type { ILoadedConfig } from '../config/config.types.ts';
import type { ICreateModelOptions } from '../model/model.types.ts';

/**
 * @summary The fields of the root `package.json` that the `build` command reads.
 */
export interface IRootManifest {
  /** The name of the workspace, for the title of the site. */
  readonly name?: unknown;
  /** The version of the workspace, for a site whose packages have none. */
  readonly version?: unknown;
}

/**
 * @summary The defaults of a build that come from the root `package.json`.
 */
export interface IBuildDefaults {
  /** The name of the workspace, when there is one. */
  readonly name?: string;
  /** The version of the workspace, when there is one. */
  readonly version?: string;
}

/**
 * @summary The options of the command line, as `parseArgs` of Node.js gives them.
 */
export interface ICommandValues {
  /** `--out`. */
  readonly out?: string | undefined;
  /** `--strict`. */
  readonly strict: boolean;
  /** `--format`. */
  readonly format: string;
  /** `--workers`. */
  readonly workers?: string | undefined;
  /** `--typescript`. */
  readonly typescript?: string | undefined;
  /** `--version-name`. */
  readonly 'version-name'?: string | undefined;
  /** `--app`. */
  readonly app?: string | undefined;
  /** `--framework`. */
  readonly framework?: string | undefined;
  /** `--force`. */
  readonly force: boolean;
  /** `--channel`. */
  readonly channel?: string | undefined;
  /** `--root`. */
  readonly root?: string | undefined;
  /** `--title`. */
  readonly title?: string | undefined;
  /** `--port`. */
  readonly port?: string | undefined;
  /** `--config`. */
  readonly config?: string | undefined;
  /** `--locale`. */
  readonly locale?: string | undefined;
  /** `--help`. */
  readonly help: boolean;
}

/**
 * @summary One command, with all that it needs.
 */
export interface ICommand {
  /** The root folder of the workspace, as an absolute path. */
  readonly root: string;
  /** The words of the command line that are not options. The first is the command. */
  readonly positionals: readonly string[];
  /** The options of the command line. */
  readonly values: ICommandValues;
  /** The config. */
  readonly loaded: ILoadedConfig;
  /** The options of the workspace discovery. */
  readonly discovery: IDiscoverOptions;
  /** The options of the model. */
  readonly model: ICreateModelOptions;
  /** The streams. */
  readonly output: IOutput;
}
