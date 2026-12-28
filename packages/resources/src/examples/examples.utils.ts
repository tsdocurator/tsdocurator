/**
 * @fileoverview
 * @summary The helpers of the example files.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { TOKEN_TYPE } from '../markdown-parser/markdown-parser.const.ts';
import type { IMarker, ISection } from './examples.types.ts';

/**
 * @summary Finds the marker of an example: the first block, when it is a comment that starts with `example`.
 * @param {ISection} section The section.
 * @returns {IMarker | undefined} The marker.
 */
export function markerOf(section: ISection): IMarker | undefined {
  const block = section.blocks[0];
  const match =
    block?.type === TOKEN_TYPE.HTML_BLOCK
      ? /^\s*<!--\s*example\b([\s\S]*?)-->/.exec(block.content)
      : null;
  if (match === null || block?.map === null || block?.map === undefined) {
    return undefined;
  }
  return {
    attributes: Object.fromEntries(
      [...(match[1] as string).matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)].map((each) => [
        each[1] as string,
        each[2] as string,
      ]),
    ),
    end: block.map[0] + match[0].split('\n').length,
  };
}
