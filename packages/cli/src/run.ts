/**
 * @fileoverview
 * @summary The commands of the `altjsdoc` CLI: `json`, `lint` and `doctor`.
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
 *
 * Milestone M5 adds the config file and the `build` command.
 *
 * @example
 * Run the CLI from a script
 * ```ts
 * process.exitCode = await run(['lint', '--strict'], { stdout: process.stdout, stderr: process.stderr });
 * ```
 * @author MathAid
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { lintModel } from '@altjsdoc/core/linker';
import type { IModelDiagnostic } from '@altjsdoc/core/model';
import { runDoctor } from '@altjsdoc/program';
import { discoverWorkspace } from '@altjsdoc/workspace';

import { createModel } from './model.ts';

/**
 * @summary A stream that the CLI can write text to, such as `process.stdout`.
 * @public
 */
export interface IWritable {
  /** Writes text to the stream. */
  readonly write: (text: string) => unknown;
}

/**
 * @summary The streams that the CLI writes to.
 * @public
 */
export interface IOutput {
  /** Normal output. */
  readonly stdout: IWritable;
  /** Problems and progress. */
  readonly stderr: IWritable;
}

/**
 * @summary The text of `altjsdoc --help`.
 * @type {string}
 */
const HELP = `Usage: altjsdoc <command> [root] [options]

Commands:
  json                  Write the linked documentation model as JSON.
  lint                  Print the problems of the build and of the lint rules.
  doctor                Check the workspace and each config before a build.

Options:
  --out <file>          json: write to this file instead of standard output.
  --strict              lint: exit with code 1 also for warnings.
  --format <text|json>  lint: the output format. Default: text.
  --workers <n>         The number of worker threads. 0 runs in one thread.
  --typescript <name>   A package name or path of the TypeScript to use. It resolves
                        from the current folder.
  --help                Show this text.
`;

/**
 * @summary The order of severities in the lint output.
 * @type {Readonly<Record<IModelDiagnostic['severity'], number>>}
 */
const SEVERITY_ORDER: Readonly<Record<IModelDiagnostic['severity'], number>> = {
  /** Errors first. */
  error: 0,
  /** Then warnings. */
  warning: 1,
  /** Then suggestions. */
  info: 2,
};

/**
 * @summary Writes one diagnostic in the form `file:line:column severity code message`.
 * @param {IModelDiagnostic} diagnostic The diagnostic.
 * @returns {string} One line.
 */
function formatDiagnostic(diagnostic: IModelDiagnostic): string {
  const place =
    diagnostic.file === undefined
      ? (diagnostic.project ?? 'workspace')
      : `${diagnostic.file}${diagnostic.line === undefined ? '' : `:${diagnostic.line}:${diagnostic.column ?? 1}`}`;
  return `${place} ${diagnostic.severity} ${diagnostic.code} ${diagnostic.message}`;
}

/**
 * @summary Runs one command of the CLI.
 *
 * @description
 * The first argument is the command. The next argument that is not an option is the
 * workspace root (default: the current folder). The function returns `0` on success, `1`
 * when `lint` finds an error (or a warning with `--strict`) or `doctor` finds a problem,
 * and `2` for wrong arguments.
 *
 * @example
 * Example 1: Write the model to a file
 * ```ts
 * await run(['json', '/repo', '--out', 'docs/model.json'], output);
 * ```
 *
 * @example
 * Example 2: Lint as JSON
 * ```ts
 * await run(['lint', '--format', 'json'], output);
 * ```
 *
 * @param {readonly string[]} argv The arguments, without the program name.
 * @param {IOutput} output The streams to write to.
 * @returns {Promise<number>} The exit code.
 *
 * @public
 */
export async function run(argv: readonly string[], output: IOutput): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        out: { type: 'string' },
        strict: { type: 'boolean', default: false },
        format: { type: 'string', default: 'text' },
        workers: { type: 'string' },
        typescript: { type: 'string' },
        help: { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    output.stderr.write(`${(error as Error).message}\n\n${HELP}`);
    return 2;
  }
  const { values, positionals } = parsed;
  const [command, rootArgument] = positionals;
  if (values.help || command === undefined) {
    output.stdout.write(HELP);
    return command === undefined && !values.help ? 2 : 0;
  }
  const root = resolve(rootArgument ?? '.');
  const workers = values.workers === undefined ? undefined : Number(values.workers);
  if (workers !== undefined && (!Number.isInteger(workers) || workers < 0)) {
    output.stderr.write('--workers must be a whole number, 0 or more.\n');
    return 2;
  }
  const options = {
    ...(workers === undefined ? {} : { workers }),
    // A TypeScript named on the command line resolves from the folder where the user runs it.
    ...(values.typescript === undefined
      ? {}
      : { typescript: values.typescript, typescriptFrom: process.cwd() }),
  };

  switch (command) {
    case 'json': {
      const model = await createModel(root, options);
      const text = `${JSON.stringify(model, null, 2)}\n`;
      if (values.out === undefined) {
        output.stdout.write(text);
      } else {
        const path = resolve(values.out);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
        output.stderr.write(`Wrote ${Object.keys(model.symbols).length} symbols to ${path}.\n`);
      }
      return 0;
    }
    case 'lint': {
      const model = await createModel(root, options);
      const problems = [...model.diagnostics, ...lintModel(model)].sort(
        (a, b) =>
          SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
          (a.file ?? '').localeCompare(b.file ?? '') ||
          (a.line ?? 0) - (b.line ?? 0),
      );
      if (values.format === 'json') {
        output.stdout.write(`${JSON.stringify(problems, null, 2)}\n`);
      } else {
        for (const problem of problems) {
          output.stdout.write(`${formatDiagnostic(problem)}\n`);
        }
      }
      const count = (severity: IModelDiagnostic['severity']): number =>
        problems.filter((problem) => problem.severity === severity).length;
      output.stderr.write(
        `${count('error')} errors, ${count('warning')} warnings, ${count('info')} suggestions.\n`,
      );
      return count('error') > 0 || (values.strict && count('warning') > 0) ? 1 : 0;
    }
    case 'doctor': {
      const workspace = discoverWorkspace(root);
      let failed = false;
      output.stdout.write(
        `Workspace: ${workspace.manager}, ${workspace.projects.length} projects.\n`,
      );
      for (const problem of workspace.diagnostics) {
        failed ||= problem.severity === 'error';
        output.stdout.write(
          `${problem.severity} ${problem.code} ${problem.project ?? ''} ${problem.message}\n`,
        );
      }
      const configs = [
        ...new Set(
          workspace.projects.flatMap((project) =>
            project.config === undefined || project.role === 'ignored' ? [] : [project.config],
          ),
        ),
      ];
      const findings = runDoctor(
        configs.map((config) => ({
          config: join(workspace.root, config),
          ...(values.typescript === undefined
            ? {}
            : { typescript: values.typescript, typescriptFrom: process.cwd() }),
        })),
      );
      findings.forEach((finding, index) => {
        failed ||= finding.severity === 'error';
        output.stdout.write(
          `${finding.severity === 'ok' ? 'ok' : 'error'} ${configs[index]}: ${finding.message}\n`,
        );
      });
      return failed ? 1 : 0;
    }
    default:
      output.stderr.write(`Unknown command "${command}".\n\n${HELP}`);
      return 2;
  }
}
