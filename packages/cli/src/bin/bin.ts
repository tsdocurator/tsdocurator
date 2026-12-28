#!/usr/bin/env node
/**
 * @fileoverview
 * @summary The `tsdocurator` executable: runs one command and sets the exit code.
 * @description The commands are in `run.ts`. This file only connects them to the process.
 * @example
 * Run the CLI in this repository
 * ```bash
 * node packages/cli/src/bin/bin.ts lint fixtures/pnpm-workspace
 * ```
 * @author MathAid
 */

import { run } from '../run/index.ts';

process.exitCode = await run(process.argv.slice(2), {
  stdout: process.stdout,
  stderr: process.stderr,
});
