/**
 * @fileoverview
 * @summary Writes the files of the site to a folder, and does not overwrite folders that altjsdoc did not make.
 * @description
 * {@linkcode writeSite} writes a marker file, `.altjsdoc-output`, in the output folder. It
 * writes to a folder only in these cases:
 *
 * | Folder                           | Result                                        |
 * | -------------------------------- | --------------------------------------------- |
 * | not there, or empty              | writes the site and the marker                |
 * | has the marker                   | removes the old version folder, then writes   |
 * | has files and no marker          | throws, and writes nothing                    |
 *
 * Only the folder of the version that the build writes is removed, so the other versions
 * of a versioned site stay.
 *
 * @example
 * Write a site
 * ```ts
 * writeSite(generateSite(model).files, 'docs-out');
 * ```
 * @author MathAid
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

/**
 * @summary The name of the marker file in the output folder.
 * @type {string}
 * @public
 */
export const OUTPUT_MARKER = '.altjsdoc-output';

/**
 * @summary The options of {@linkcode writeSite}.
 * @public
 */
export interface IWriteOptions {
  /** The folders to remove before the write, relative to the output folder. Default: none. */
  readonly replace?: readonly string[];
  /** The files to copy as they are: by path in the folder, the absolute path of the source. */
  readonly copies?: ReadonlyMap<string, string>;
}

/**
 * @summary Writes the files of a site to a folder.
 *
 * @description
 * The function checks the folder first (see the table of this file). When the folder has
 * the marker, it removes the top folder of each path in `replace`, so pages that a symbol
 * no longer has do not stay. Then it writes every file and the marker.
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
 * writeSite(files, 'docs-out', { replace: ['1.1.0'], copies: new Map([['1.1.0/assets/docs/logo.png', '/repo/docs/logo.png']]) });
 * ```
 *
 * @param {ReadonlyMap<string, string>} files The files, by path in the folder.
 * @param {string} folder The output folder.
 * @param {IWriteOptions} [options] The folders to remove before the write, and the files to copy.
 * @returns {number} The number of files written.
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
        `The folder ${root} has files that altjsdoc did not make. Use an empty folder, or remove the files.`,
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
  for (const name of options.replace ?? []) {
    rmSync(join(root, name), { recursive: true, force: true });
  }
  mkdirSync(root, { recursive: true });
  writeFileSync(
    join(root, OUTPUT_MARKER),
    'This folder is made by altjsdoc. A build can replace its files.\n',
  );
  for (const [path, content] of files) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  for (const [path, source] of copies) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
  }
  return files.size + copies.size;
}
