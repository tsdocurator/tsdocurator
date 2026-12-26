/**
 * @fileoverview
 * @summary The environments of the reference server: a `package.json` with its installed packages.
 * @description
 * The operator gives the manifests. A client sends a manifest too, but only one with the same
 * hash works: a manifest from a client would let any page install packages on the server.
 *
 * ```text
 *   --environment docs/examples.package.json
 *        |  LF line ends, SHA-256
 *        v
 *   <cache>/<hash>/package.json      without the packages of the workspace
 *   <cache>/<hash>/node_modules/     npm install --ignore-scripts, one time
 * ```
 * @author MathAid
 */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { environmentHash, manifestText } from '@tsdocurator/runner-protocol';

/**
 * @summary An installed environment.
 * @public
 */
export interface IPreparedEnvironment {
  /** The folder with `node_modules`. */
  readonly folder: string;
  /** Whether it was ready before the call. */
  readonly cached: boolean;
}

/**
 * @summary The environments that the operator gave.
 * @public
 */
export interface IEnvironments {
  /** The hashes of the environments that are installed. */
  readonly ready: () => string[];
  /** The folder of an installed environment, or `undefined`. */
  readonly folderOf: (hash: string) => string | undefined;
  /** Installs an environment, or returns `undefined` when the operator did not give it. */
  readonly prepare: (hash: string) => Promise<IPreparedEnvironment> | undefined;
}

/**
 * @summary Runs `npm install` in a folder, with no install scripts.
 * @param {string} folder The folder with the `package.json`.
 * @returns {Promise<void>}
 */
function install(folder: string): Promise<void> {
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
        reject(new Error(errors.trim() || `npm install ended with the code ${code}.`));
      }
    });
  });
}

/**
 * @summary Removes the packages of the workspace from a manifest: they come from the source, and a registry may not have them.
 * @param {string} manifest The text of the manifest.
 * @param {ReadonlySet<string>} local The names of the packages of the workspace.
 * @returns {string} The text of the manifest to install.
 */
function withoutLocal(manifest: string, local: ReadonlySet<string>): string {
  const value = JSON.parse(manifest) as Record<string, unknown>;
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    const names = value[field];
    if (names !== null && typeof names === 'object') {
      value[field] = Object.fromEntries(Object.entries(names).filter(([name]) => !local.has(name)));
    }
  }
  return JSON.stringify(value, null, 2);
}

/**
 * @summary Reads the manifests of the operator, and installs each one on first use.
 *
 * @description
 * An environment installs in a temporary folder, which then gets its real name. So a broken
 * install never looks like a ready one, and two servers can share a cache.
 *
 * @example
 * Example 1: One environment
 * ```ts
 * const environments = await createEnvironments(['docs/examples.package.json'], cache, new Set());
 * await environments.prepare(hash);
 * ```
 *
 * @example
 * Example 2: A manifest that the operator did not give
 * ```ts
 * environments.prepare('sha256-00…'); // undefined
 * ```
 *
 * @param {readonly string[]} files The `package.json` files of the operator.
 * @param {string} cache The folder for the installed environments.
 * @param {ReadonlySet<string>} local The names of the packages of the workspace.
 * @returns {Promise<IEnvironments>} The environments.
 *
 * @throws {Error} When a file cannot be read.
 * @throws {SyntaxError} When a file is not JSON.
 *
 * @public
 */
export async function createEnvironments(
  files: readonly string[],
  cache: string,
  local: ReadonlySet<string>,
): Promise<IEnvironments> {
  const manifests = new Map<string, string>();
  for (const file of files) {
    const text = manifestText(await readFile(file, 'utf8'));
    JSON.parse(text);
    manifests.set(environmentHash(text), text);
  }
  const running = new Map<string, Promise<IPreparedEnvironment>>();
  // The workspace packages change the install, so they are part of the folder name.
  const suffix = createHash('sha256')
    .update([...local].sort().join('\n'))
    .digest('hex')
    .slice(0, 8);
  const folder = (hash: string): string => join(cache, `${hash.slice('sha256-'.length)}-${suffix}`);
  const folderOf = (hash: string): string | undefined =>
    manifests.has(hash) && existsSync(folder(hash)) ? folder(hash) : undefined;

  return {
    ready: () => [...manifests.keys()].filter((hash) => folderOf(hash) !== undefined),
    folderOf,
    prepare(hash) {
      const manifest = manifests.get(hash);
      if (manifest === undefined) {
        return undefined;
      }
      const target = folder(hash);
      if (existsSync(target)) {
        return Promise.resolve({ folder: target, cached: true });
      }
      const known = running.get(hash);
      if (known !== undefined) {
        return known;
      }
      const job = (async (): Promise<IPreparedEnvironment> => {
        await mkdir(cache, { recursive: true });
        const work = await mkdtemp(join(cache, 'install-'));
        try {
          await writeFile(join(work, 'package.json'), withoutLocal(manifest, local));
          await install(work);
          if (!existsSync(target)) {
            await rename(work, target);
          }
        } finally {
          await rm(work, { recursive: true, force: true });
        }
        return { folder: target, cached: false };
      })().finally(() => running.delete(hash));
      running.set(hash, job);
      return job;
    },
  };
}
