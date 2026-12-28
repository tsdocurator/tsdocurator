/**
 * @fileoverview
 * @summary The environments of the reference server: a `package.json` with its installed packages.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { environmentHash, manifestText } from '@tsdocurator/runner-protocol';
import { installManifest, isFolderThere, readManifestFile } from './environments.io.ts';
import type { IEnvironments, IPreparedEnvironment } from './environments.types.ts';
import { withoutLocal } from './environments.utils.ts';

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
    const text = manifestText(await readManifestFile(file));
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
    manifests.has(hash) && isFolderThere(folder(hash)) ? folder(hash) : undefined;

  return {
    ready: () => [...manifests.keys()].filter((hash) => folderOf(hash) !== undefined),
    folderOf,
    prepare(hash) {
      const manifest = manifests.get(hash);
      if (manifest === undefined) {
        return undefined;
      }
      const target = folder(hash);
      if (isFolderThere(target)) {
        return Promise.resolve({ folder: target, cached: true });
      }
      const known = running.get(hash);
      if (known !== undefined) {
        return known;
      }
      const job = (async (): Promise<IPreparedEnvironment> => {
        await installManifest(cache, target, withoutLocal(manifest, local));
        return { folder: target, cached: false };
      })().finally(() => running.delete(hash));
      running.set(hash, job);
      return job;
    },
  };
}
