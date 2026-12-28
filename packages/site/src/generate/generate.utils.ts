/**
 * @fileoverview
 * @summary The helpers of the generator.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { createHash } from 'node:crypto';

import type { ISourceOptions } from './generate.types.ts';

/**
 * @summary Makes the function that returns the web address of a line in the source.
 * @param {ISourceOptions} source The address, with its placeholders.
 * @returns {(file: string, line: number) => string} The function.
 */
export function sourceUrlOf({
  url,
  commit = 'HEAD',
}: ISourceOptions): (file: string, line: number) => string {
  return (file, line) => {
    const values: Readonly<Record<string, string>> = {
      // A folder can have a name such as "[id]" or "a#b".
      file: file.split('/').map(encodeURIComponent).join('/'),
      line: String(line),
      commit,
    };
    return url.replace(/\{(file|line|commit)\}/g, (_all, name: string) => values[name] as string);
  };
}

/**
 * @summary Hashes the files that the pages load: the scripts, the styles, the icons and the data.
 * @param {ReadonlyMap<string, string>} files The files.
 * @returns {string} The first 8 hexadecimal digits of the SHA-256.
 */
export function buildHash(files: ReadonlyMap<string, string>): string {
  const hash = createHash('sha256');
  for (const [path, content] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    hash.update(`${path}\0${content}\0`);
  }
  return hash.digest('hex').slice(0, 8);
}
