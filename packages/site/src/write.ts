/**
 * @fileoverview
 * @summary Writes the files of the site to a folder, and does not overwrite folders that tsdocurator did not make.
 * @description
 * {@linkcode writeSite} writes a marker file, `.tsdocurator-output`, in the output folder. It
 * writes to a folder only in these cases:
 *
 * | Folder                           | Result                                        |
 * | -------------------------------- | --------------------------------------------- |
 * | not there, or empty              | writes the site and the marker                |
 * | has the marker                   | removes the old files of the version, then writes |
 * | has files and no marker          | throws, and writes nothing                    |
 *
 * Only the folders that the build replaces lose files, so the other versions of a versioned
 * site stay.
 *
 * @example
 * Write a site
 * ```ts
 * writeSite(generateSite(model).files, 'docs-out');
 * ```
 * @author MathAid
 */

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  rmdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

/**
 * @summary The name of the marker file in the output folder.
 * @type {string}
 * @public
 */
export const OUTPUT_MARKER = '.tsdocurator-output';

/**
 * @summary The options of {@linkcode writeSite}.
 * @public
 */
export interface IWriteOptions {
  /** The folders that this build replaces, relative to the output folder: their other files go away. Default: none. */
  readonly replace?: readonly string[];
  /** The files to copy as they are: by path in the folder, the absolute path of the source. */
  readonly copies?: ReadonlyMap<string, string>;
}

/**
 * @summary Removes the files under a folder that a new build does not have, and the folders that are empty after that.
 * @param {string} folder The folder. It can be missing.
 * @param {ReadonlySet<string>} keep The absolute paths of the files of the new build.
 * @returns {boolean} `true` when nothing is left in the folder.
 */
function removeOthers(folder: string, keep: ReadonlySet<string>): boolean {
  if (!existsSync(folder)) {
    return true;
  }
  let left = 0;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory() ? !removeOthers(path, keep) : keep.has(path)) {
      left += 1;
    } else if (!entry.isDirectory()) {
      rmSync(path, { force: true });
    }
  }
  if (left === 0) {
    rmdirSync(folder);
  }
  return left === 0;
}

/**
 * @summary Reads a text file that can be missing.
 * @param {string} path The path.
 * @returns {string | undefined} The text, or `undefined` when there is no such file.
 */
function textOf(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return undefined;
  }
}

/**
 * @summary Writes the files of a site to a folder.
 *
 * @description
 * The function checks the folder first (see the table of this file). When the folder has
 * the marker, it removes the old files of each folder in `replace`, so pages that a symbol
 * no longer has do not stay. Then it writes the marker, and every file whose text is not the
 * same as before. A page that did not change is never missing during a build.
 *
 * @example
 * Example 1: Write a new site
 * ```ts
 * writeSite(files, 'docs-out');
 * ```
 *
 * @example
 * Example 2: Write a version and keep the others, with the images of the resources
 * ```ts
 * writeSite(files, 'docs-out', { replace: ['1.1.0'], copies: new Map([['1.1.0/files/docs/logo.png', '/repo/docs/logo.png']]) });
 * ```
 *
 * @param {ReadonlyMap<string, string>} files The files, by path in the folder.
 * @param {string} folder The output folder.
 * @param {IWriteOptions} [options] The folders to remove before the write, and the files to copy.
 * @returns {number} The number of files of the build.
 *
 * @throws {Error} When the folder has files and no marker, or a path goes out of the folder.
 *
 * @public
 */
export function writeSite(
  files: ReadonlyMap<string, string>,
  folder: string,
  options: IWriteOptions = {},
): number {
  const root = resolve(folder);
  if (existsSync(root)) {
    const entries = readdirSync(root);
    if (entries.length > 0 && !entries.includes(OUTPUT_MARKER)) {
      throw new Error(
        `The folder ${root} has files that tsdocurator did not make. Use an empty folder, or remove the files.`,
      );
    }
  }
  const copies = options.copies ?? new Map<string, string>();
  for (const path of [...files.keys(), ...copies.keys(), ...(options.replace ?? [])]) {
    const inside = relative(root, resolve(root, path));
    if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) {
      throw new Error(`The path ${path} is outside the output folder.`);
    }
  }
  const keep = new Set([...files.keys(), ...copies.keys()].map((path) => join(root, path)));
  for (const name of options.replace ?? []) {
    removeOthers(join(root, name), keep);
  }
  mkdirSync(root, { recursive: true });
  writeFileSync(
    join(root, OUTPUT_MARKER),
    'This folder is made by tsdocurator. A build can replace its files.\n',
  );
  for (const [path, content] of files) {
    const target = join(root, path);
    if (textOf(target) !== content) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    }
  }
  for (const [path, source] of copies) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
  }
  return files.size + copies.size;
}
