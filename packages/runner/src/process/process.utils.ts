/**
 * @fileoverview
 * @summary The helpers of the programs.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { pathToFileURL } from 'node:url';

import { EXAMPLE_SCHEME } from '../compile/index.ts';
import type { IHiddenText } from './process.types.ts';

/**
 * @summary Returns the start of a text that fits in a number of bytes, with no character cut in two.
 * @param {string} text The text.
 * @param {number} bytes The number of bytes.
 * @returns {string} The start of the text.
 */
export function cutToBytes(text: string, bytes: number): string {
  // A decoder in stream mode leaves out the bytes of a character that is not complete.
  return new TextDecoder().decode(Buffer.from(text, 'utf8').subarray(0, bytes), { stream: true });
}

/**
 * @summary Makes a function that hides the folder of the run in the output.
 * @description
 * A stack trace has the path of the file, and the path has the name of a user of the server.
 * The text comes in pieces, so the function holds back an end that can be the start of a path.
 * @param {string} folder The folder of the run.
 * @returns {(text: string, last: boolean) => string} The function. With `last`, it holds nothing back.
 */
export function hideFolder(folder: string): (text: string, last: boolean) => string {
  const hidden: IHiddenText[] = [
    { find: EXAMPLE_SCHEME, show: '' },
    { find: `${pathToFileURL(folder).href}/`, show: '' },
    { find: folder.replaceAll('\\', '\\\\'), show: '/run' },
    { find: folder, show: '/run' },
    { find: folder.replaceAll('\\', '/'), show: '/run' },
  ];
  let held = '';
  return (text, last) => {
    let out = held + text;
    held = '';
    for (const { find, show } of hidden) {
      out = out.replaceAll(find, show);
    }
    if (last) {
      return out;
    }
    let length = 0;
    for (const { find } of hidden) {
      for (let size = Math.min(find.length - 1, out.length); size > length; size -= 1) {
        if (out.endsWith(find.slice(0, size))) {
          length = size;
        }
      }
    }
    held = out.slice(out.length - length);
    return out.slice(0, out.length - length);
  };
}
