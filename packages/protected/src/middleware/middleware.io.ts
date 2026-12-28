/**
 * @fileoverview
 * @summary The I/O of the handler of protected files.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { createReadStream, realpathSync, statSync, type Stats } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { join, sep } from 'node:path';

/**
 * @summary Finds a file of the folder.
 * @param {string} root The absolute path of the folder.
 * @param {string | undefined} path The path in the folder.
 * @returns {{ file: string, stats: Stats } | undefined} The file, or `undefined` when the folder does not have it, or when a link leads out of the folder.
 */
export function fileOf(
  root: string,
  path: string | undefined,
):
  | Readonly<{
      /** The absolute path. */
      file: string;
      /** The size and the date. */
      stats: Stats;
    }>
  | undefined {
  if (path === undefined) {
    return undefined;
  }
  try {
    const file = realpathSync(join(root, path));
    const stats = statSync(file);
    return file.startsWith(realpathSync(root) + sep) && stats.isFile()
      ? { file, stats }
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * @summary Writes a file to an answer. When the read fails, the answer ends with no more data.
 * @param {string} file The absolute path of the file.
 * @param {ServerResponse} response The answer. It has its headers already.
 * @param {(error: unknown) => void} onError Gets the error of the read.
 */
export function sendFile(
  file: string,
  response: ServerResponse,
  onError: (error: unknown) => void,
): void {
  createReadStream(file)
    .on('error', (error) => {
      onError(error);
      response.destroy();
    })
    .pipe(response);
}
