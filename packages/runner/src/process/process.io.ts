/**
 * @fileoverview
 * @summary The I/O of the programs.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PROGRAM_FILE } from './process.const.ts';

/**
 * @summary Returns the environment variables of a program.
 * @description
 * On Windows, Node.js adds variables that are missing, such as the name of the user. So they
 * have neutral values here.
 * @param {string} folder The folder of the run.
 * @returns {Record<string, string>} The variables.
 */
export function programEnvironment(folder: string): Record<string, string> {
  if (process.platform !== 'win32') {
    return {};
  }
  const root = process.env['SystemRoot'] ?? 'C:\\Windows';
  return {
    SystemRoot: root,
    windir: root,
    SystemDrive: root.slice(0, 2),
    HOMEDRIVE: folder.slice(0, 2),
    HOMEPATH: '\\',
    LOGONSERVER: '',
    PATH: '',
    TEMP: folder,
    USERDOMAIN: '',
    USERNAME: 'runner',
    USERPROFILE: folder,
  };
}

/**
 * @summary Makes the folder of one run, with the program in it.
 * @param {string} code The code of the program, an ES module.
 * @returns {Promise<string>} The real path of the folder. The file is `main.mjs`.
 */
export async function makeRunFolder(code: string): Promise<string> {
  // The permission model compares real paths, and a temporary folder can be a link.
  const folder = await mkdtemp(join(realpathSync.native(tmpdir()), 'tsdocurator-run-'));
  await writeFile(join(folder, PROGRAM_FILE), code);
  return folder;
}

/**
 * @summary Removes the folder of a run. A folder that cannot go away is not a problem of the run.
 * @param {string} folder The path.
 * @returns {Promise<void>} Resolves when the folder is not there, or when it stays.
 */
export function removeRunFolder(folder: string): Promise<void> {
  return rm(folder, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
}

/**
 * @summary Starts the program of a run with no rights: it can read its own folder, and nothing else.
 * @param {string} node The path of Node.js. It must obey `--permission`.
 * @param {string} folder The folder of the run.
 * @param {number} memoryMb The largest heap in megabytes.
 * @returns {ChildProcessWithoutNullStreams} The process. The caller stops it.
 */
export function spawnProgram(
  node: string,
  folder: string,
  memoryMb: number,
): ChildProcessWithoutNullStreams {
  return spawn(
    node,
    [
      '--permission',
      `--allow-fs-read=${folder}`,
      `--max-old-space-size=${memoryMb}`,
      '--no-warnings',
      '--enable-source-maps',
      join(folder, PROGRAM_FILE),
    ],
    { cwd: folder, env: programEnvironment(folder), stdio: 'pipe', windowsHide: true },
  );
}
