/**
 * @fileoverview
 * @summary The constants of the programs of the conformance runner.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { IConformancePrograms } from './programs.types.ts';

/**
 * @summary The line that the `output` program repeats. It has characters of two, three and four bytes.
 * @type {string}
 */
const OUTPUT_LINE = 'é 世界 🎉 0123456789\n';

/**
 * @summary The number of times that the `output` program writes its line: enough for more than one piece of a pipe.
 * @type {number}
 */
const OUTPUT_LINES = 4000;

/**
 * @summary The text that the `output` program writes to stdout. A server that cuts a character in two breaks it.
 * @type {string}
 * @public
 */
export const OUTPUT_TEXT: string = OUTPUT_LINE.repeat(OUTPUT_LINES);

/**
 * @summary The programs for JavaScript runtimes.
 * @type {IConformancePrograms}
 */
export const SCRIPT: IConformancePrograms = Object.freeze({
  output: `console.error('problem');\nprocess.stdout.write(${JSON.stringify(OUTPUT_LINE)}.repeat(${OUTPUT_LINES}));\n`,
  exit: `process.exitCode = 3;\n`,
  echo: `process.stdin.pipe(process.stdout);\n`,
  loop: `console.log('ready');\nsetInterval(() => {}, 1000);\n`,
  flood: `const text = 'flood '.repeat(1000);\nconst write = () => { console.log(text); setImmediate(write); };\nwrite();\n`,
  broken: `const value = ;\nconsole.log(value);\n`,
});

/**
 * @summary The programs that the conformance runner has, by language.
 * @type {Readonly<Record<string, IConformancePrograms>>}
 * @public
 */
export const CONFORMANCE_PROGRAMS: Readonly<Record<string, IConformancePrograms>> = Object.freeze({
  js: SCRIPT,
  ts: SCRIPT,
});
