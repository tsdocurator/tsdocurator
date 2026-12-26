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

/**
 * @summary The programs of one language: the source text of one file for each.
 * @public
 */
export interface IConformancePrograms {
  /** Writes {@linkcode OUTPUT_TEXT} to stdout and `problem` with a line end to stderr. */
  readonly output: string;
  /** Ends with the exit code 3. */
  readonly exit: string;
  /** Copies its input to stdout, and ends when the input ends. */
  readonly echo: string;
  /** Prints `ready` with a line end, then never ends. */
  readonly loop: string;
  /** Prints with no end. */
  readonly flood: string;
  /** Does not compile. */
  readonly broken: string;
}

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
const SCRIPT: IConformancePrograms = {
  output: `console.error('problem');\nprocess.stdout.write(${JSON.stringify(OUTPUT_LINE)}.repeat(${OUTPUT_LINES}));\n`,
  exit: `process.exitCode = 3;\n`,
  echo: `process.stdin.pipe(process.stdout);\n`,
  loop: `console.log('ready');\nsetInterval(() => {}, 1000);\n`,
  flood: `const text = 'flood '.repeat(1000);\nconst write = () => { console.log(text); setImmediate(write); };\nwrite();\n`,
  broken: `const value = ;\nconsole.log(value);\n`,
};

/**
 * @summary The programs that the conformance runner has, by language.
 * @type {Readonly<Record<string, IConformancePrograms>>}
 * @public
 */
export const CONFORMANCE_PROGRAMS: Readonly<Record<string, IConformancePrograms>> = {
  js: SCRIPT,
  ts: SCRIPT,
};
