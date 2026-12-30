/**
 * @fileoverview
 * @summary The helper for the names of data files.
 * @description
 * It has no state and no I/O.
 * @author MathAid
 */

import { DATA_FILE } from './data-file.const.ts';

/**
 * @summary Returns the name that a data file has outside its package.
 *
 * @description
 * A code file loses the ending that the package on JSR gives it. Each other name stays, so a text
 * file such as `robots.txt` keeps its own ending.
 *
 * @example
 * Example 1: A template in the package on JSR
 * ```ts
 * dataFileName('src/main.ts.txt'); // 'src/main.ts'
 * ```
 *
 * @example
 * Example 2: A file with its own name
 * ```ts
 * dataFileName('robots.txt'); // 'robots.txt'
 * ```
 *
 * @param {string} name The name or the path of the file in the package.
 * @returns {string} The name or the path for the output.
 *
 * @public
 */
export function dataFileName(name: string): string {
  return DATA_FILE.exec(name)?.[1] ?? name;
}
