/**
 * @fileoverview
 * @summary The I/O of the templates.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataFileName, folderEntries } from '@tsdocurator/workspace';

/** The folder of the templates. The path is the same from `src` and from `dist`. */
export const TEMPLATES = fileURLToPath(new URL('../../templates/', import.meta.url));

/**
 * @summary Lists the files under a folder.
 * @param {string} folder The folder.
 * @param {string} [at] The path of the folder in the result, with `/` at its end. Default: `''`.
 * @returns {string[]} The paths, with `/` separators.
 */
export function filesIn(folder: string, at = ''): string[] {
  return folderEntries(folder).flatMap((entry) =>
    entry.isDirectory()
      ? filesIn(join(folder, entry.name), `${at}${entry.name}/`)
      : [`${at}${entry.name}`],
  );
}

/**
 * @summary Reads one layer of the templates.
 * @description
 * A template has more than one layer, for example `shared`, `vite` and `vue`.
 * @param {string} layer The name of the folder in `templates`.
 * @returns {Map<string, string>} The text of each file, with its path in the project. The line breaks are `\n`.
 */
export function readLayer(layer: string): Map<string, string> {
  const folder = join(TEMPLATES, layer);
  return new Map(
    filesIn(folder).map((path) => [
      dataFileName(path),
      readFileSync(join(folder, path), 'utf8').replace(/\r\n/g, '\n'),
    ]),
  );
}

/**
 * @summary Reads the record of a framework project.
 * @param {string} file The path of the record.
 * @returns {string} The text. The function throws the error of the file system when there is no file.
 */
export function readRecordText(file: string): string {
  return readFileSync(file, 'utf8');
}
