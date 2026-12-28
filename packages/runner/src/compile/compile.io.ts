/**
 * @fileoverview
 * @summary The I/O of the compiler of examples: the built-in modules of this Node.js.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { isBuiltin } from 'node:module';

/**
 * @summary Says if a name is a built-in module of Node.js.
 * @param {string} name The name, with or without `node:`.
 * @returns {boolean} `true` for a name such as `fs` or `node:fs`.
 */
export function isNodeModule(name: string): boolean {
  return isBuiltin(name);
}
