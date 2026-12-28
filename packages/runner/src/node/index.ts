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

export { findNode, programNode } from './node.ts';
