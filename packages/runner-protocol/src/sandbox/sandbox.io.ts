/**
 * @fileoverview
 * @summary The I/O of the sandbox page.
 * @description
 * Only this file of the module reads or changes something outside the process.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';

import { NAMES } from './sandbox.const.ts';

/**
 * @summary Returns the scripts of a sandboxed frame.
 * @description
 * The docs site has them as files, for a frame with an opaque origin. The sandbox page has
 * them in its HTML.
 *
 * @example
 * Example 1: The names, in the order in which they load
 * ```ts
 * [...sandboxScripts().keys()]; // ['console-format.js', 'playground-frame.js']
 * ```
 *
 * @example
 * Example 2: Add them to the files of a site
 * ```ts
 * for (const [name, text] of sandboxScripts()) files.set(`assets/js/${name}`, text);
 * ```
 *
 * @returns {ReadonlyMap<string, string>} The text of each script, by file name.
 *
 * @public
 */
export function sandboxScripts(): ReadonlyMap<string, string> {
  return new Map(
    NAMES.map((name) => [
      name,
      readFileSync(new URL(`../../assets/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'),
    ]),
  );
}
