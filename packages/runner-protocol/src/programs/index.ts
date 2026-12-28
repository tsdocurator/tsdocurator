/**
 * @fileoverview
 * @summary The small programs that the conformance runner sends to a server.
 * @description
 * Each program tests one promise of the protocol. The programs of this file are for
 * JavaScript and TypeScript runtimes. The author of a server for another language gives the
 * same programs in that language.
 *
 * ```text
 *   output   stdout: OUTPUT_TEXT, stderr: "problem\n", then ends with the code 0
 *   exit     ends with the code 3
 *   echo     copies its input to stdout, and ends when the input ends
 *   loop     prints "ready\n", then never ends
 *   flood    prints with no end
 *   broken   does not compile
 * ```
 * @author MathAid
 */

export { CONFORMANCE_PROGRAMS, OUTPUT_TEXT } from './programs.const.ts';
export type { IConformancePrograms } from './programs.types.ts';
