/**
 * @fileoverview
 * @summary Finds a Node.js that takes the rights of a program away.
 * @description
 * The runner itself can run on Bun or Deno. They accept the option `--permission` and do not obey
 * it, so a program there has every right of the server. The runner asks each candidate for the
 * rights of a program, and uses only one that gives none.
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
