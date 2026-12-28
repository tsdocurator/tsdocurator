/**
 * @fileoverview
 * @summary The I/O of the tokens: it reads `tokens.json` of the package.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';

import type { ITokenSet } from '../webkrnl/index.ts';

/**
 * @summary Reads the token set of the default theme, and freezes each object in it.
 * @returns {ITokenSet} The token set.
 */
export function readTokenFile(): ITokenSet {
  const text = readFileSync(new URL('../../tokens.json', import.meta.url), 'utf8');
  // The reviver gets the inner objects first, so the whole set is frozen at the end.
  return JSON.parse(text, (_key, value: unknown) => Object.freeze(value)) as ITokenSet;
}
