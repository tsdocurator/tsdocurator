/**
 * @fileoverview
 * @summary Builds the docs of one past release from its commit, away from the working tree (P-033, R-59, R-60).
 * @description
 * An old release installs old dependencies, and one of them can be harmful today. So the
 * build does not touch the working tree, runs no install script, and sees no secret:
 *
 * ```text
 *   <temporary folder>/tree     a git worktree at the commit, with no hooks
 *        |
 *        +-- install             the package manager of its lockfile, no scripts, clean environment
 *        +-- tsdocurator build   a process of its own, the config of today, clean environment
 *        |
 *   <target>/<version>/          the docs, in a static site or in a framework project
 * ```
 *
 * The folder and the worktree go away at the end, also after a failure.
 *
 * @example
 * Build one release
 * ```ts
 * const target = ['--out', '/repo/docs-out'] as const;
 * const { problem } = await buildRelease({ root: '/repo', version: '1.2.0', commit, target });
 * ```
 * @author MathAid
 */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { git } from './release-sources.ts';

/**
 * @summary The time that the install and the build of a release have, each one, in milliseconds.
 * @type {number}
 */
const TIMEOUT = 15 * 60_000;

/**
 * @summary The environment variables that a program needs to start, find its cache and show text. No other one passes.
 * @type {RegExp}
 */
const PLAIN_VARIABLES =
  /^(?:PATH|PATHEXT|SYSTEMROOT|SYSTEMDRIVE|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|HOME|HOMEDRIVE|HOMEPATH|USERPROFILE|USER|USERNAME|LOGNAME|SHELL|APPDATA|LOCALAPPDATA|PROGRAMDATA|PROGRAMFILES(?:\(X86\))?|PROGRAMW6432|LANG|LC_\w+|TZ|XDG_\w+|PNPM_HOME|COREPACK_HOME|VOLTA_HOME|NVM_\w+|FNM_\w+|CI)$/i;

/**
 * @summary The environment variables of the network, only for the install. The address of a proxy can have a password.
 * @type {RegExp}
 */
const NETWORK_VARIABLES =
  /^(?:HTTPS?_PROXY|NO_PROXY|ALL_PROXY|NODE_EXTRA_CA_CERTS|SSL_CERT_(?:FILE|DIR))$/i;

/**
 * @summary Makes the environment of a program that works on an old release: only the variables that it needs.
 *
 * @example
 * Example 1: A token does not pass
 * ```ts
 * cleanEnvironment({ PATH: '/bin', NPM_TOKEN: 'x' }); // { PATH: '/bin' }
 * ```
 *
 * @example
 * Example 2: The install can use a proxy, and a variable of the config
 * ```ts
 * cleanEnvironment(process.env, { network: true, names: ['NPM_TOKEN'] });
 * ```
 *
 * @param {NodeJS.ProcessEnv} env The environment of tsdocurator.
 * @param {ICleanOptions} [options] What passes too.
 * @returns {NodeJS.ProcessEnv} The new environment.
 *
 * @internal
 */
export function cleanEnvironment(
  env: NodeJS.ProcessEnv,
  options: ICleanOptions = {},
): NodeJS.ProcessEnv {
  const names = new Set(options.names ?? []);
  return Object.fromEntries(
    Object.entries(env).filter(
      ([name]) =>
        PLAIN_VARIABLES.test(name) ||
        names.has(name) ||
        (options.network === true && NETWORK_VARIABLES.test(name)),
    ),
  );
}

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
 * @summary Tells if a lockfile of Yarn is from Yarn 2 or later.
 * @param {string} file The path of the lockfile.
 * @returns {boolean} `true` for Yarn 2 or later.
 */
function isYarnBerry(file: string): boolean {
  return /^__metadata:/m.test(readFileSync(file, 'utf8'));
}

/**
 * @summary Finds the install command of a workspace: from the lockfile in its folder, else in the nearest folder above.
 *
 * @example
 * Example 1: A pnpm workspace
 * ```ts
 * installOf('/tmp/tree', '/tmp/tree')?.command; // 'pnpm install --frozen-lockfile --ignore-scripts'
 * ```
 *
 * @example
 * Example 2: No lockfile
 * ```ts
 * installOf('/tmp/empty', '/tmp/empty'); // undefined
 * ```
 *
 * @param {string} root The folder of the workspace.
 * @param {string} top The highest folder to look in.
 * @returns {IInstall | undefined} The command, or `undefined` when there is no lockfile.
 *
 * @internal
 */
export function installOf(root: string, top: string): IInstall | undefined {
  for (let folder = root; ; folder = dirname(folder)) {
    const has = (name: string): boolean => existsSync(join(folder, name));
    const command = has('pnpm-lock.yaml')
      ? 'pnpm install --frozen-lockfile --ignore-scripts'
      : has('bun.lock') || has('bun.lockb')
        ? 'bun install --frozen-lockfile --ignore-scripts'
        : has('yarn.lock')
          ? isYarnBerry(join(folder, 'yarn.lock'))
            ? 'yarn install --immutable --mode=skip-build'
            : 'yarn install --frozen-lockfile --ignore-scripts --non-interactive'
          : has('package-lock.json') || has('npm-shrinkwrap.json')
            ? 'npm ci --ignore-scripts --no-audit --no-fund'
            : undefined;
    if (command !== undefined) {
      return { command, folder };
    }
    if (folder === top || dirname(folder) === folder) {
      return undefined;
    }
  }
}

/**
 * @summary The result of a program.
 */
interface IProgramResult {
  /** The exit code. `undefined` when the program did not start, or was stopped. */
  readonly code?: number;
  /** The standard output and the standard error. */
  readonly text: string;
}

/**
 * @summary The options of {@linkcode runProgram}.
 */
interface IProgramOptions {
  /** The working folder. */
  readonly cwd: string;
  /** The environment. */
  readonly env: NodeJS.ProcessEnv;
  /** Stops the program and every program that it started. */
  readonly signal?: AbortSignal;
}

/**
 * @summary Runs a program to its end, with a limit of time.
 * @param {string} command The program, or a command line for the shell when `args` is missing.
 * @param {readonly string[] | undefined} args The arguments.
 * @param {IProgramOptions} options The folder, the environment and the signal.
 * @returns {Promise<IProgramResult>} The exit code and the output.
 */
function runProgram(
  command: string,
  args: readonly string[] | undefined,
  options: IProgramOptions,
): Promise<IProgramResult> {
  const isWindows = process.platform === 'win32';
  return new Promise((done) => {
    let text = '';
    const child = spawn(command, args ?? [], {
      cwd: options.cwd,
      env: options.env,
      // The package managers are .cmd files on Windows, which only a shell starts.
      shell: args === undefined,
      // A group of its own, so the end stops the programs that a package manager started too.
      detached: !isWindows,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const stop = (): void => {
      if (child.pid === undefined || child.exitCode !== null) {
        return;
      }
      if (isWindows) {
        spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      } else {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          // The group ended already.
        }
      }
    };
    const timer = setTimeout(() => {
      text += `\nIt was stopped after ${TIMEOUT / 60_000} minutes.`;
      stop();
    }, TIMEOUT);
    options.signal?.addEventListener('abort', stop, { once: true });
    const end = (result: IProgramResult): void => {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', stop);
      done(result);
    };
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (part: string) => (text += part));
    }
    child.once('error', (error) => end({ text: error.message }));
    child.once('close', (code) => end({ ...(code === null ? {} : { code }), text }));
  });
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
 * @summary Returns the last lines of an output, which have the reason of a failure.
 * @param {string} text The output.
 * @returns {string} The lines, each one with two spaces before it.
 */
function lastLines(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .slice(-8)
    .map((line) => `  ${line}`)
    .join('\n');
}

/**
 * @summary Builds the docs of one past release.
 *
 * @description
 * The function makes a git worktree of the commit in a temporary folder, installs the
 * dependencies from the lockfile of the commit, and runs `tsdocurator build` in a process of its
 * own. A commit with no lockfile has no install. The function does not throw: a release that
 * cannot be built has a `problem`, so the next one still gets its docs (R-59).
 *
 * @example
 * Example 1: A release of a repository
 * ```ts
 * const target = ['--app', '/repo/docs-app'] as const;
 * const result = await buildRelease({ root: '/repo', version: '1.2.0', commit: 'a1b2c3d…', target });
 * if (result.problem !== undefined) console.error(result.problem);
 * ```
 *
 * @example
 * Example 2: With the config and the title of today
 * ```ts
 * await buildRelease({ ...release, args: ['--config', '/repo/tsdocurator.config.yaml', '--title', 'Lib'] });
 * ```
 *
 * @param {IBuildReleaseOptions} options The release, the workspace and the site.
 * @returns {Promise<IBuildReleaseResult>} The problem, and the output of the build.
 *
 * @internal
 */
export async function buildRelease(options: IBuildReleaseOptions): Promise<IBuildReleaseResult> {
  const { root, version, commit, date, target, signal } = options;
  const temporary = mkdtempSync(join(realpathSync.native(tmpdir()), 'tsdocurator-release-'));
  // Short names, because the paths of node_modules are long, and Windows has a limit.
  const tree = join(temporary, 'tree');
  const noHooks = join(temporary, 'no-hooks');
  mkdirSync(noHooks);
  try {
    // The workspace can be a folder of a larger repository.
    const prefix = git(root, ['rev-parse', '--show-prefix']).text;
    const added = git(root, [
      '-c',
      `core.hooksPath=${noHooks}`,
      '-c',
      'core.longpaths=true',
      'worktree',
      'add',
      '--detach',
      tree,
      commit,
    ]);
    if (!added.ok) {
      return { problem: `Git cannot get the commit:\n${lastLines(added.error)}`, lines: [] };
    }
    const workspace = join(tree, prefix);
    if (!existsSync(workspace)) {
      return { problem: `The commit has no folder ${prefix}`, lines: [] };
    }
    const install = installOf(workspace, tree);
    if (install !== undefined) {
      const { code, text } = await runProgram(install.command, undefined, {
        cwd: install.folder,
        env: {
          ...cleanEnvironment(process.env, { network: true, names: options.installEnv ?? [] }),
          // The shell of Windows looks for a program in the working folder first.
          NoDefaultCurrentDirectoryInExePath: '1',
          COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
          CI: '1',
        },
        ...(signal === undefined ? {} : { signal }),
      });
      if (code !== 0) {
        return { problem: `"${install.command}" failed:\n${lastLines(text)}`, lines: [] };
      }
    }
    if (signal?.aborted === true) {
      return { problem: 'It was stopped.', lines: [] };
    }
    const bin = fileURLToPath(new URL(`./bin${extname(import.meta.url)}`, import.meta.url));
    const { code, text } = await runProgram(
      process.execPath,
      [
        ...('deno' in process.versions ? ['run', '--allow-all'] : []),
        bin,
        'build',
        workspace,
        '--version-name',
        version,
        // A release is not a channel, also when the config names one for the builds of today.
        '--channel',
        '',
        ...target,
        ...(options.args ?? []),
      ],
      {
        // A TypeScript named on the command line resolves from the folder of the user.
        cwd: process.cwd(),
        env: {
          ...cleanEnvironment(process.env),
          ...(date === undefined
            ? {}
            : { SOURCE_DATE_EPOCH: String(Date.parse(`${date}T00:00:00Z`) / 1000) }),
        },
        ...(signal === undefined ? {} : { signal }),
      },
    );
    return code === 0
      ? { lines: text.split(/\r?\n/).filter((line) => line !== '') }
      : { problem: `"tsdocurator build" failed:\n${lastLines(text)}`, lines: [] };
  } finally {
    // Node removes a link and not its target. The packages of pnpm are links.
    try {
      rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } finally {
      // The folder is gone, so this removes only what the repository remembers about it.
      git(root, ['worktree', 'remove', '--force', tree]);
    }
  }
}
