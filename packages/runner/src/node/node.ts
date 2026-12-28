/**
 * @fileoverview
 * @summary Finds a Node.js that takes the rights of a program away.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { NodeMissingError } from '../runner.error.ts';
import { nodeFiles, obeysPermission, ownRuntime, programPath } from './node.io.ts';

/**
 * @summary Returns the first Node.js that takes the rights of a program away.
 *
 * @example
 * Example 1: The runner runs on Node.js
 * ```ts
 * await findNode(); // process.execPath
 * ```
 *
 * @example
 * Example 2: The runner runs on Bun, and Node.js is installed
 * ```ts
 * await findNode(); // '/usr/bin/node'
 * ```
 *
 * @param {string} [own] The program to ask first. Default: the one that runs this module.
 * @param {string} [path] The folders to search, as in the variable `PATH`.
 * @returns {Promise<string>} The path of the program.
 *
 * @throws {NodeMissingError} When there is none.
 *
 * @internal
 */
export async function findNode(
  own: string = ownRuntime(),
  path: string = programPath(),
): Promise<string> {
  for (const file of nodeFiles(own, path)) {
    if (await obeysPermission(file)) {
      return file;
    }
  }
  throw new NodeMissingError(
    'The runner needs Node.js 22.13 or later on PATH: it runs each program with the option --permission. No other runtime takes the rights of a program away.',
  );
}

/**
 * @summary The search of {@linkcode programNode}, one for the whole process.
 * @type {Promise<string> | undefined}
 */
let search: Promise<string> | undefined;

/**
 * @summary Returns the Node.js for the programs, and searches it one time.
 *
 * @example
 * Example 1: Start a program
 * ```ts
 * spawn(await programNode(), ['--permission', file]);
 * ```
 *
 * @example
 * Example 2: Refuse to start a server with no safe Node.js
 * ```ts
 * await programNode(); // throws
 * ```
 *
 * @returns {Promise<string>} The path of the program.
 *
 * @throws {NodeMissingError} When there is none.
 *
 * @internal
 */
export function programNode(): Promise<string> {
  search ??= findNode().catch((error: unknown) => {
    // Node.js can come later, so the next call searches again.
    search = undefined;
    throw error;
  });
  return search;
}
