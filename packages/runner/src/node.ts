/**
 * @fileoverview
 * @summary Finds a Node.js that takes the rights of a program away.
 * @description
 * The runner itself can run on Bun or Deno. They accept the option `--permission` and do not
 * obey it, so a program would have every right of the server. The runner asks each candidate
 * what a program may do, and uses only one that says no to everything.
 *
 * ```text
 *   the program that runs the server, then each `node` on PATH
 *        |  --permission: may I read, write, start a program?
 *        v
 *   no, no, no --> use it          any other answer, or none --> the next one
 *   no more candidates --> an error, and no program runs
 * ```
 * @author MathAid
 */

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';

/**
 * @summary The program that asks for the rights.
 * @type {string}
 */
const QUESTION =
  "process.stdout.write(['fs.read','fs.write','child'].map((right)=>String(process.permission?.has(right))).join())";

/**
 * @summary The time for the answer, in milliseconds. A busy computer starts a program slowly.
 * @type {number}
 */
const ANSWER_MS = 15_000;

/**
 * @summary Asks a program whether `--permission` takes its rights away.
 * @param {string} file The path of the program.
 * @returns {Promise<boolean>} `true` when it does.
 */
function obeysPermission(file: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(
      file,
      ['--permission', '--no-warnings', '-e', QUESTION],
      { timeout: ANSWER_MS, windowsHide: true },
      (error, stdout) => resolve(error === null && stdout === 'false,false,false'),
    );
  });
}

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
 * @throws {Error} When there is none.
 *
 * @internal
 */
export async function findNode(
  own: string = process.execPath,
  path: string = process.env['PATH'] ?? '',
): Promise<string> {
  const name = process.platform === 'win32' ? 'node.exe' : 'node';
  // A relative folder on PATH depends on the working folder, so it is not a safe place.
  const others = path
    .split(delimiter)
    .filter((folder) => isAbsolute(folder))
    .map((folder) => join(folder, name));
  for (const file of new Set([own, ...others])) {
    if (existsSync(file) && (await obeysPermission(file))) {
      return file;
    }
  }
  throw new Error(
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
 * @throws {Error} When there is none.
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
