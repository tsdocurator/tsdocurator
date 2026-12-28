/**
 * @fileoverview
 * @summary Runs a compiled program in a Node.js process with few rights.
 * @description
 * Each run has its own process and its own temporary folder. The permission model of Node.js
 * lets the program read only that folder. It cannot write files, start programs, or load
 * native add-ons, and it gets no environment variables of the server. Bun and Deno have no such
 * model, so `node.ts` looks for a Node.js that obeys it.
 *
 * ```text
 *   node --permission --allow-fs-read=<folder> --max-old-space-size=256 <folder>/main.mjs
 *     a path of the server in the output --> hidden
 *     stdout, stderr --> onOutput     over the limit --> the process ends
 *     the time is over, or stop() --> the process ends
 * ```
 *
 * This is not a sandbox for a public network: the program can still use the network and the
 * processor. A public server needs containers or virtual machines (R-33).
 * @author MathAid
 */

export { startProgram } from './process.ts';
export type { IProgram, IProgramExit, IProgramOptions } from './process.types.ts';
