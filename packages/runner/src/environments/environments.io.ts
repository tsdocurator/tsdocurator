/**
 * @fileoverview
 * @summary The I/O of the environments.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { InstallError } from './environments.error.ts';

/**
 * @summary Runs `npm install` in a folder, with no install scripts.
 * @param {string} folder The folder with the `package.json`.
 * @returns {Promise<void>}
 */
export function install(folder: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // npm is a script on Windows, so it needs a shell. The command has no text from outside.
    const child = spawn(
      'npm install --ignore-scripts --omit=dev --no-audit --no-fund --loglevel=error',
      {
        cwd: folder,
        shell: true,
        stdio: ['ignore', 'ignore', 'pipe'],
        windowsHide: true,
      },
    );
    let errors = '';
    child.stderr.setEncoding('utf8').on('data', (text: string) => {
      errors = (errors + text).slice(-2000);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new InstallError(errors.trim() || `npm install ended with the code ${code}.`));
      }
    });
  });
}

/**
 * @summary Reads the `package.json` of an environment.
 * @param {string} file The path of the file.
 * @returns {Promise<string>} The text.
 */
export function readManifestFile(file: string): Promise<string> {
  return readFile(file, 'utf8');
}

/**
 * @summary Says if a folder is there.
 * @param {string} folder The path.
 * @returns {boolean} `true` when it is.
 */
export function isFolderThere(folder: string): boolean {
  return existsSync(folder);
}

/**
 * @summary Installs the packages of a manifest, and puts them in their folder in one step.
 * @description
 * The install runs in a folder with a random name, and gets its real name at the end. So a folder
 * with the real name is always complete. When another process was faster, its folder stays.
 * @param {string} cache The folder of all environments.
 * @param {string} target The folder of this environment.
 * @param {string} manifest The text of the `package.json`.
 * @returns {Promise<void>} Resolves when the folder is there.
 */
export async function installManifest(
  cache: string,
  target: string,
  manifest: string,
): Promise<void> {
  await mkdir(cache, { recursive: true });
  const work = await mkdtemp(join(cache, 'install-'));
  try {
    await writeFile(join(work, 'package.json'), manifest);
    await install(work);
    if (!existsSync(target)) {
      await rename(work, target);
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
