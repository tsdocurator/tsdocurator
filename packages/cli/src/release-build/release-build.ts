/**
 * @fileoverview
 * @summary Builds the docs of one past release from its commit, away from the working tree (P-033, R-59, R-60).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { dirname, join } from 'node:path';
import { SECOND } from '../cli.const.ts';
import { environment, git, isThere, readText, startFolder } from '../cli.io.ts';
import {
  makeReleaseFolder,
  ownProgram,
  removeReleaseFolder,
  runProgram,
} from './release-build.io.ts';
import type { IBuildReleaseOptions, IBuildReleaseResult, IInstall } from './release-build.types.ts';
import { cleanEnvironment, lastLines } from './release-build.utils.ts';

/**
 * @summary Tells if a lockfile of Yarn is from Yarn 2 or later.
 * @param {string} file The path of the lockfile.
 * @returns {boolean} `true` for Yarn 2 or later.
 */
function isYarnBerry(file: string): boolean {
  return /^__metadata:/m.test(readText(file));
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
    const has = (name: string): boolean => isThere(join(folder, name));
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
 * @summary Builds the docs of one past release.
 *
 * @description
 * The function makes a git worktree of the commit in a temporary folder. It installs the
 * dependencies from the lockfile of the commit, and runs `tsdocurator build` in a process of its
 * own. A commit with no lockfile has no install. The function does not throw: a release that cannot
 * be built has a `problem`, so the next one still gets its docs (R-59).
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
  const { folder, tree, noHooks } = makeReleaseFolder();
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
    if (!isThere(workspace)) {
      return { problem: `The commit has no folder ${prefix}`, lines: [] };
    }
    const install = installOf(workspace, tree);
    if (install !== undefined) {
      const { code, text } = await runProgram(install.command, undefined, {
        cwd: install.folder,
        env: {
          ...cleanEnvironment(environment(), { network: true, names: options.installEnv ?? [] }),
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
    const own = ownProgram();
    const { code, text } = await runProgram(
      own.command,
      [
        ...own.args,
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
        cwd: startFolder(),
        env: {
          ...cleanEnvironment(environment()),
          ...(date === undefined
            ? {}
            : { SOURCE_DATE_EPOCH: String(Date.parse(`${date}T00:00:00Z`) / SECOND) }),
        },
        ...(signal === undefined ? {} : { signal }),
      },
    );
    return code === 0
      ? { lines: text.split(/\r?\n/).filter((line) => line !== '') }
      : { problem: `"tsdocurator build" failed:\n${lastLines(text)}`, lines: [] };
  } finally {
    try {
      removeReleaseFolder(folder);
    } finally {
      // The folder is gone, so this removes only what the repository remembers about it.
      git(root, ['worktree', 'remove', '--force', tree]);
    }
  }
}
