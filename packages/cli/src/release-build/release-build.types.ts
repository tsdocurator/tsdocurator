/**
 * @fileoverview
 * @summary The types of the build of a past release.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The options of {@linkcode cleanEnvironment}.
 * @internal
 */
export interface ICleanOptions {
  /** Passes the proxy and the certificates. Default: `false`. */
  readonly network?: boolean;
  /** The names of other variables that pass. */
  readonly names?: readonly string[];
}

/**
 * @summary How to install a workspace from its lockfile, with no scripts.
 * @internal
 */
export interface IInstall {
  /** The command. It is a constant of this file, so a shell can run it. */
  readonly command: string;
  /** The folder of the lockfile. */
  readonly folder: string;
}

/**
 * @summary The result of a program.
 */
export interface IProgramResult {
  /** The exit code. `undefined` when the program did not start, or was stopped. */
  readonly code?: number;
  /** The standard output and the standard error. */
  readonly text: string;
}

/**
 * @summary The options of {@linkcode runProgram}.
 */
export interface IProgramOptions {
  /** The working folder. */
  readonly cwd: string;
  /** The environment. */
  readonly env: NodeJS.ProcessEnv;
  /** Stops the program and every program that it started. */
  readonly signal?: AbortSignal;
}

/**
 * @summary The options of {@linkcode buildRelease}.
 * @internal
 */
export interface IBuildReleaseOptions {
  /** The root folder of the workspace, in the clone. */
  readonly root: string;
  /** The version, and its folder in the site. */
  readonly version: string;
  /** The commit. */
  readonly commit: string;
  /** The date of the release, `YYYY-MM-DD`. Default: the date of the commit. */
  readonly date?: string;
  /** Where the docs go: the output folder of a static site (`--out`), or a framework project (`--app`). The path is absolute. */
  readonly target: readonly [option: '--out' | '--app', folder: string];
  /** More arguments of `tsdocurator build`, such as the config and the title. */
  readonly args?: readonly string[];
  /** The names of environment variables that the install gets. */
  readonly installEnv?: readonly string[];
  /** Stops the build. */
  readonly signal?: AbortSignal;
}

/**
 * @summary The result of {@linkcode buildRelease}.
 * @internal
 */
export interface IBuildReleaseResult {
  /** Why the site did not get the docs. Missing for a success. */
  readonly problem?: string;
  /** The lines that `tsdocurator build` wrote. */
  readonly lines: readonly string[];
}

/**
 * @summary The temporary folder of one build.
 */
export interface IReleaseFolder {
  /** The folder. */
  readonly folder: string;
  /** The folder for the worktree of the commit. It is not there yet. */
  readonly tree: string;
  /** An empty folder, so git runs no hook of the repository. */
  readonly noHooks: string;
}

/**
 * @summary How to start this CLI again.
 */
export interface IOwnProgram {
  /** The program of the runtime. */
  readonly command: string;
  /** Its first arguments: the options of the runtime, and the file of the CLI. */
  readonly args: readonly string[];
}
