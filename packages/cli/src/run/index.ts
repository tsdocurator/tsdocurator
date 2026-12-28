/**
 * @fileoverview
 * @summary The commands of the `tsdocurator` CLI: `json`, `lint`, `doctor`, `build`, `create-app`, `upgrade-app`, `serve`, `i18n` and `releases`.
 * @description
 * {@linkcode run} reads the arguments, runs one command, writes to the given streams, and
 * returns the exit code. It does not call `process.exit`, so tests and other tools can
 * call it.
 *
 * | Command  | Does                                                                         |
 * | -------- | ---------------------------------------------------------------------------- |
 * | `json`   | Writes the linked model as JSON, to a file (`--out`) or to standard output    |
 * | `lint`   | Prints every problem of the build and the lint rules, with file and line      |
 * | `doctor` | Checks the workspace and each config before a build, and explains problems   |
 * | `build`  | Writes the static site to a folder (`--out`, default `docs-out`), or the generated zone of a framework project (`--app`) |
 * | `create-app` | Writes a new framework project (`--framework`), and its generated zone    |
 * | `upgrade-app` | Brings the changes of a newer template into a framework project, and keeps the changes of the user |
 * | `serve`  | Serves a built site on `127.0.0.1` (`--port`, default 4173)                    |
 * | `i18n extract` | Writes the translation catalog of each target locale                   |
 * | `releases` | Lists the past releases, or builds their docs (see `releases-command.ts`)   |
 *
 * @example
 * Run the CLI from a script
 * ```ts
 * process.exitCode = await run(['lint', '--strict'], { stdout: process.stdout, stderr: process.stderr });
 * ```
 * @author MathAid
 */

export { run, type IOutput, type IWritable } from './run.ts';
