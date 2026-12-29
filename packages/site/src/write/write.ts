/**
 * @fileoverview
 * @summary Writes the files of the site to a folder, and does not overwrite folders that tsdocurator did not make.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { isAbsolute, join, relative, resolve } from 'node:path';

import { OUTPUT_MARKER } from './write.const.ts';
import { OutputFolderError } from './write.error.ts';
import { copyTo, namesIn, removeOthers, writeChanged } from './write.io.ts';
import type { IWriteOptions } from './write.types.ts';

/**
 * @summary Writes the files of a site to a folder.
 *
 * @description
 * The function checks the folder first (see the table in `index.ts`). When the folder has the
 * marker, it removes the old files of each folder in `replace`. So the page of a symbol that is
 * gone does not stay. Then it writes the marker, and every file whose text is not the same as
 * before. A page that did not change is never missing during a build.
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
 * @throws {OutputFolderError} When the folder has files and no marker, or a path goes out of the folder.
 *
 * @public
 */
export function writeSite(
  files: ReadonlyMap<string, string>,
  folder: string,
  options: IWriteOptions = {},
): number {
  const root = resolve(folder);
  const entries = namesIn(root);
  if (entries.length > 0 && !entries.includes(OUTPUT_MARKER)) {
    throw new OutputFolderError('foreign-files', root);
  }
  const copies = options.copies ?? new Map<string, string>();
  for (const path of [...files.keys(), ...copies.keys(), ...(options.replace ?? [])]) {
    const inside = relative(root, resolve(root, path));
    if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) {
      throw new OutputFolderError('outside-path', path);
    }
  }
  const keep = new Set([...files.keys(), ...copies.keys()].map((path) => join(root, path)));
  for (const name of options.replace ?? []) {
    removeOthers(join(root, name), keep);
  }
  writeChanged(
    join(root, OUTPUT_MARKER),
    'This folder is made by tsdocurator. A build can replace its files.\n',
  );
  for (const [path, content] of files) {
    writeChanged(join(root, path), content);
  }
  for (const [path, source] of copies) {
    copyTo(source, join(root, path));
  }
  return files.size + copies.size;
}
