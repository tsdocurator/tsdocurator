/**
 * @fileoverview
 * @summary The I/O of the versions.
 * @description
 * Only this file of the module runs a script of the pages.
 * @author MathAid
 */

import { runInNewContext } from 'node:vm';

import { readText } from '../site.io.ts';
import type { IPageMatch } from './versions.types.ts';

/**
 * @summary Loads the functions that the build shares with the pages.
 * @description
 * The file `assets/js/versions.js` is a classic script, because the pages load it from the disk
 * too. So it runs in its own context here.
 * @returns {IPageMatch} The functions.
 * @throws {Error} When the file is not in the package.
 */
export function loadPageMatch(): IPageMatch {
  const sandbox: {
    /** The functions that the script adds. */
    TDCVersions?: IPageMatch;
  } = {};
  runInNewContext(readText(new URL('../../assets/js/versions.js', import.meta.url)), sandbox);
  return sandbox.TDCVersions as IPageMatch;
}
