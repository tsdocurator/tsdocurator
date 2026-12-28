/**
 * @fileoverview
 * @summary The I/O of the build of a past release.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TIMEOUT } from './release-build.const.ts';
import type {
  IOwnProgram,
  IProgramOptions,
  IProgramResult,
  IReleaseFolder,
} from './release-build.types.ts';

/**
 * @summary Runs a program to its end, with a limit of time.
 * @param {string} command The program, or a command line for the shell when `args` is missing.
 * @param {readonly string[] | undefined} args The arguments.
 * @param {IProgramOptions} options The folder, the environment and the signal.
 * @returns {Promise<IProgramResult>} The exit code and the output.
 */
export function runProgram(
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
 * @summary Makes the temporary folder of one build.
 * @returns {IReleaseFolder} The paths in the folder.
 */
export function makeReleaseFolder(): IReleaseFolder {
  const folder = mkdtempSync(join(realpathSync.native(tmpdir()), 'tsdocurator-release-'));
  // Short names, because the paths of node_modules are long, and Windows has a limit.
  const noHooks = join(folder, 'no-hooks');
  mkdirSync(noHooks);
  return { folder, tree: join(folder, 'tree'), noHooks };
}

/**
 * @summary Removes the temporary folder of one build, with all that is in it.
 * @param {string} folder The folder.
 * @throws {Error} When a file cannot be removed.
 */
export function removeReleaseFolder(folder: string): void {
  // Node removes a link and not its target. The packages of pnpm are links.
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

/**
 * @summary Returns how to start this CLI again, with the same runtime.
 * @returns {IOwnProgram} The program, and its first arguments.
 */
export function ownProgram(): IOwnProgram {
  const bin = fileURLToPath(new URL(`../bin/bin${extname(import.meta.url)}`, import.meta.url));
  return {
    command: process.execPath,
    args: [...('deno' in process.versions ? ['run', '--allow-all'] : []), bin],
  };
}
