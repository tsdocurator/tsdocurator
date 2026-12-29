/**
 * @fileoverview
 * @summary What the scripts of a release know about the packages: their folders, their manifests, and how to start a program.
 * @description
 * ```text
 *   build-packages.ts  --> packages/<name>/dist
 *   check-packages.ts  --> build, publish to a registry on this computer, install, use
 *   publish.ts         --> build, check, publish to GitHub Packages or npm
 * ```
 * @author MathAid
 */

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The root folder of the repository. */
export const ROOT = fileURLToPath(new URL('..', import.meta.url));

/**
 * @summary The parts of a `package.json` that the scripts read.
 */
export interface IManifest {
  /** The name, with the scope. */
  readonly name: string;
  /** The version. */
  readonly version: string;
  /** What the package is, in one sentence. */
  readonly description?: string;
  /** `true` for a package that nobody publishes. */
  readonly private?: boolean;
  /** The license, as an SPDX name, or `UNLICENSED`. */
  readonly license?: string;
  /** The repository. */
  readonly repository?: {
    /** The address of the repository. */
    readonly url: string;
    /** The folder of the package. */
    readonly directory?: string;
  };
  /** The programs: the file of each command. */
  readonly bin?: Readonly<Record<string, string>>;
  /** The packages that a user gets with it. */
  readonly dependencies?: Readonly<Record<string, string>>;
  /** The packages that only the work on the package needs. */
  readonly devDependencies?: Readonly<Record<string, string>>;
  /** The packages that a user must have. */
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

/**
 * @summary A package of the workspace that a release has.
 */
export interface IWorkspacePackage {
  /** The name of the folder in `packages/`. */
  readonly folder: string;
  /** The absolute path of the folder. */
  readonly dir: string;
  /** The `package.json`. */
  readonly manifest: IManifest;
}

/**
 * @summary Returns the packages that a release has, in the order of their folders.
 * @returns {IWorkspacePackage[]} The packages.
 */
export function releasePackages(): IWorkspacePackage[] {
  return readdirSync(join(ROOT, 'packages'))
    .map((folder) => {
      const dir = join(ROOT, 'packages', folder);
      const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as IManifest;
      return { folder, dir, manifest };
    })
    .filter(({ manifest }) => manifest.private !== true);
}

/**
 * @summary The options of {@linkcode runProgram}.
 */
export interface IRunOptions {
  /** The working folder. Default: the root of the repository. */
  readonly cwd?: string;
  /** The environment. Default: the one of this process. */
  readonly env?: NodeJS.ProcessEnv;
  /** `true` returns the output. Default: `false`, and the program writes to the terminal. */
  readonly isQuiet?: boolean;
}

/**
 * @summary Runs a program to its end.
 * @description
 * On Windows, `pnpm` and `npm` are command files, which only a shell can start. So the
 * arguments must be plain words, with no space and no sign that a shell reads.
 * @param {string} program The program.
 * @param {readonly string[]} args The arguments.
 * @param {IRunOptions} [options] The folder, the environment, and where the output goes.
 * @returns {SpawnSyncReturns<string>} The exit code and the output.
 * @throws {Error} When a command file on Windows gets an argument that a shell can read as more
 * than one word.
 */
export function runProgram(
  program: string,
  args: readonly string[],
  options: IRunOptions = {},
): SpawnSyncReturns<string> {
  const needsShell = process.platform === 'win32' && (program === 'pnpm' || program === 'npm');
  const unsafe = needsShell ? args.find((arg) => !/^[\w@%+=:,./\\~-]+$/.test(arg)) : undefined;
  if (unsafe !== undefined) {
    throw new Error(`The argument "${unsafe}" is not safe for a command file.`);
  }
  return spawnSync(needsShell ? [program, ...args].join(' ') : program, needsShell ? [] : args, {
    cwd: options.cwd ?? ROOT,
    env: options.env ?? process.env,
    encoding: 'utf8',
    stdio: options.isQuiet === true ? 'pipe' : 'inherit',
    shell: needsShell,
    maxBuffer: 64 * 1024 * 1024,
  });
}

/**
 * @summary Returns the file of the program of a package, as its `package.json` names it.
 * @description
 * A script does not write this path itself, so a program can move. In an installed package it is
 * the compiled file, and in the repository it is the source.
 * @param {string} folder The folder of the package. It must have exactly one program.
 * @returns {string} The full path of the file.
 * @throws {Error} When the package does not have exactly one program.
 */
export function programOf(folder: string): string {
  const { bin = {} } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as IManifest;
  const [file, ...others] = Object.values(bin);
  if (file === undefined || others.length > 0) {
    throw new Error(`The package in ${folder} does not have exactly one program.`);
  }
  return join(folder, file);
}
