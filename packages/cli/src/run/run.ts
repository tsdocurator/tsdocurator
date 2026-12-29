/**
 * @fileoverview
 * @summary The commands of the `tsdocurator` CLI: `json`, `lint`, `doctor`, `build`, `create-app`, `upgrade-app`, `serve`, `i18n` and `releases`.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { DATA_FOLDER, upgradeApp, type IUpgradedFile } from '@tsdocurator/app';
import { lintModel } from '@tsdocurator/core/linker';
import { PROJECT_ROLE, SEVERITY, type TSeverity } from '@tsdocurator/core/model';
import { runDoctor } from '@tsdocurator/program';
import { serveSite } from '@tsdocurator/site';
import { discoverWorkspace } from '@tsdocurator/workspace';

import { buildCommand } from '../build-command/index.ts';
import { startFolder, writeText } from '../cli.io.ts';
import type { IOutput } from '../cli.types.ts';
import type { ICommand, ICommandValues } from '../command/command.types.ts';
import { appProblem, BOTH_FOLDERS, outFolder, rootManifest, shownPath } from '../command/index.ts';
import type { ILoadedConfig } from '../config/config.types.ts';
import { loadConfig } from '../config/index.ts';
import { i18nCommand } from '../i18n-command/index.ts';
import { createModel } from '../model/index.ts';
import { releasesCommand } from '../releases-command/index.ts';
import { landingFile } from '../site-options/index.ts';
import { HELP, SEVERITY_ORDER } from './run.const.ts';
import { formatDiagnostic } from './run.utils.ts';

/**
 * @summary Joins the config and the command line into the command that runs.
 * @param {string} root The root folder of the workspace.
 * @param {ILoadedConfig} loaded The config.
 * @param {ICommandValues} values The options of the command line.
 * @param {readonly string[]} positionals The other words of the command line.
 * @param {IOutput} output The streams.
 * @returns {ICommand} The command.
 */
function commandOf(
  root: string,
  loaded: ILoadedConfig,
  values: ICommandValues,
  positionals: readonly string[],
  output: IOutput,
): ICommand {
  const { config } = loaded;
  const workspace = config.workspace ?? {};
  // A TypeScript of the command line resolves from the folder where the user runs the command. A
  // TypeScript of the config resolves from the folder of the config.
  const typescript =
    values.typescript !== undefined
      ? { typescript: values.typescript, typescriptFrom: startFolder() }
      : config.typescript !== undefined
        ? { typescript: config.typescript, typescriptFrom: loaded.dir }
        : {};
  const discovery = {
    ...(workspace.roles === undefined ? {} : { roles: workspace.roles }),
    ...(workspace.configs === undefined ? {} : { configs: workspace.configs }),
  };
  const workers = values.workers === undefined ? config.workers : Number(values.workers);
  const landing = landingFile(loaded);
  // The build of a past release has the config of today, but it reads the files of the release.
  const fromRoot = (path: string): string => {
    const here = relative(root, path);
    return (here.startsWith('..') ? relative(loaded.dir, path) : here).split('\\').join('/');
  };
  const model = {
    ...(workers === undefined ? {} : { workers }),
    ...typescript,
    ...discovery,
    ...(config.examples === undefined ? {} : { examples: config.examples }),
    resources: {
      ...config.resources,
      ...(landing === undefined ? {} : { landing: fromRoot(landing) }),
      // i18n extract can name a locale that is not a target yet.
      locales: [
        ...new Set([
          ...(config.locales?.targets ?? []),
          ...(values.locale === undefined ? [] : [values.locale]),
        ]),
      ],
    },
  };
  return { root, positionals, values, loaded, discovery, model, output };
}

/**
 * @summary Runs `json`: writes the model to a file, or to the standard output.
 * @param {ICommand} command The command.
 * @returns {Promise<number>} The exit code.
 */
async function jsonCommand({ root, values, model: options, output }: ICommand): Promise<number> {
  const model = await createModel(root, options);
  const text = `${JSON.stringify(model, null, 2)}\n`;
  if (values.out === undefined) {
    output.stdout.write(text);
  } else {
    const path = resolve(values.out);
    writeText(path, text);
    output.stderr.write(`Wrote ${Object.keys(model.symbols).length} symbols to ${path}.\n`);
  }
  return 0;
}

/**
 * @summary Runs `lint`: writes every problem of the build and of the lint rules.
 * @param {ICommand} command The command.
 * @returns {Promise<number>} The exit code: 1 for an error, and for a warning with `--strict`.
 */
async function lintCommand({ root, values, model: options, output }: ICommand): Promise<number> {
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
  const count = (severity: TSeverity): number =>
    problems.filter((problem) => problem.severity === severity).length;
  output.stderr.write(
    `${count(SEVERITY.ERROR)} errors, ${count(SEVERITY.WARNING)} warnings, ${count(SEVERITY.INFO)} suggestions.\n`,
  );
  return count(SEVERITY.ERROR) > 0 || (values.strict && count(SEVERITY.WARNING) > 0) ? 1 : 0;
}

/**
 * @summary Runs `doctor`: checks the workspace and each config, and explains the problems.
 * @param {ICommand} command The command.
 * @returns {number} The exit code: 1 when a check fails.
 */
function doctorCommand({ root, loaded, discovery, model, output }: ICommand): number {
  const found = discoverWorkspace(root, discovery);
  let failed = false;
  output.stdout.write(`Workspace: ${found.manager}, ${found.projects.length} projects.\n`);
  if (loaded.file !== undefined) {
    output.stdout.write(`Config: ${loaded.file}\n`);
  }
  for (const problem of found.diagnostics) {
    failed ||= problem.severity === SEVERITY.ERROR;
    output.stdout.write(
      `${problem.severity} ${problem.code} ${problem.project ?? ''} ${problem.message}\n`,
    );
  }
  const configs = [
    ...new Set(
      found.projects.flatMap((project) =>
        project.config === undefined || project.role === PROJECT_ROLE.IGNORED
          ? []
          : [project.config],
      ),
    ),
  ];
  const findings = runDoctor(
    configs.map((config) => ({
      config: join(found.root, config),
      ...(model.typescript === undefined ? {} : { typescript: model.typescript }),
      ...(model.typescriptFrom === undefined ? {} : { typescriptFrom: model.typescriptFrom }),
    })),
  );
  findings.forEach((finding, index) => {
    failed ||= finding.severity === SEVERITY.ERROR;
    output.stdout.write(
      `${finding.severity === 'ok' ? 'ok' : 'error'} ${configs[index]}: ${finding.message}\n`,
    );
  });
  return failed ? 1 : 0;
}

/**
 * @summary Says what `upgrade-app` did: one line for each file, its notes, and the next step.
 * @param {string} app The folder of the project.
 * @param {readonly IUpgradedFile[]} files The files.
 * @param {IOutput} output The streams.
 * @returns {number} The exit code: 1 when a file has a conflict, else 0.
 */
function showUpgrade(app: string, files: readonly IUpgradedFile[], output: IOutput): number {
  if (files.length === 0) {
    output.stdout.write('The project has the newest template already.\n');
    return 0;
  }
  for (const { path, state, notes } of files) {
    output.stdout.write(
      `${state.padEnd(8)}  ${path}\n${notes.map((note) => `          ${note}\n`).join('')}`,
    );
  }
  const conflicts = files.filter(({ state }) => state === 'conflict').length;
  const lead =
    conflicts === 0
      ? 'Next:'
      : `${conflicts === 1 ? 'One file needs' : `${conflicts} files need`} a decision of yours. Then:`;
  output.stdout.write(`\n${lead}\n  cd ${shownPath(app)}\n  npm install\n  npm run docs\n`);
  return conflicts === 0 ? 0 : 1;
}

/**
 * @summary Runs `upgrade-app`: brings the changes of a newer template into a framework project.
 * @param {ICommand} command The command.
 * @returns {number} The exit code: 2 for a folder that is not a project, 1 for a conflict or an error, else 0.
 */
function upgradeCommand({ root, values, output }: ICommand): number {
  const app = resolve(values.app ?? join(root, 'docs-app'));
  const problem = appProblem(app, false, undefined);
  if (problem !== undefined) {
    output.stderr.write(`${problem}\n`);
    return 2;
  }
  try {
    return showUpgrade(app, upgradeApp(app), output);
  } catch (error) {
    output.stderr.write(`${(error as Error).message}\n`);
    return 1;
  }
}

/**
 * @summary Runs `releases`: checks the options, and gives the rest to {@linkcode releasesCommand}.
 * @param {ICommand} command The command.
 * @returns {Promise<number>} The exit code.
 */
async function pastReleases(command: ICommand): Promise<number> {
  const { root, positionals, values, loaded, discovery, output } = command;
  const app = values.app === undefined ? undefined : resolve(values.app);
  const problem =
    app !== undefined && values.out !== undefined
      ? BOTH_FOLDERS
      : appProblem(app, false, undefined);
  if (problem !== undefined) {
    output.stderr.write(`${problem}\n`);
    return 2;
  }
  const title = values.title ?? loaded.config.title ?? rootManifest(root).name;
  return releasesCommand(positionals.slice(1), {
    root,
    loaded,
    discovery,
    out: app === undefined ? outFolder(loaded, values.out) : join(app, DATA_FOLDER),
    ...(app === undefined ? {} : { app }),
    isForced: values.force,
    ...(title === undefined ? {} : { title }),
    isJson: values.format === 'json',
    args: [
      ...(values.typescript === undefined ? [] : ['--typescript', values.typescript]),
      ...(values.workers === undefined ? [] : ['--workers', values.workers]),
    ],
    output,
  });
}

/**
 * @summary Runs `serve`: serves a built site until the server stops.
 * @param {ICommand} command The command. Its first argument is the folder of the site.
 * @returns {Promise<number>} The exit code: 2 for a wrong port, else 0.
 */
async function serveCommand({ positionals, values, output }: ICommand): Promise<number> {
  const port = values.port === undefined ? 4173 : Number(values.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    output.stderr.write('--port must be a whole number from 0 to 65535.\n');
    return 2;
  }
  const server = await serveSite(resolve(positionals[1] ?? 'docs-out'), { port });
  output.stdout.write(`Serving at ${server.url}. Press Ctrl+C to stop.\n`);
  await new Promise((done) => server.server.once('close', done));
  return 0;
}

/**
 * @summary Runs one command of the CLI.
 *
 * @description
 * The first argument is the command. The next argument that is not an option is the workspace root
 * (default: the current folder). For `serve`, it is the site folder. The function returns `0` on
 * success, and `2` for wrong arguments. It returns `1` when `lint` finds an error (or a warning
 * with `--strict`), when `doctor` finds a problem, or when `build` cannot write its folder. `serve`
 * returns only when the server stops.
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
        'version-name': { type: 'string' },
        app: { type: 'string' },
        framework: { type: 'string' },
        force: { type: 'boolean', default: false },
        channel: { type: 'string' },
        root: { type: 'string' },
        title: { type: 'string' },
        port: { type: 'string' },
        config: { type: 'string' },
        locale: { type: 'string' },
        help: { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    output.stderr.write(`${(error as Error).message}\n\n${HELP}`);
    return 2;
  }
  const { values, positionals } = parsed;
  const [command] = positionals;
  // "i18n extract" has a subcommand, so its root is the third argument. The arguments of
  // "releases build" are versions.
  const rootArgument =
    command === 'i18n' ? positionals[2] : command === 'releases' ? values.root : positionals[1];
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
  let loaded: ILoadedConfig = { config: {}, dir: root };
  if (command !== 'serve' && command !== 'upgrade-app') {
    try {
      loaded = await loadConfig(root, values.config);
    } catch (error) {
      output.stderr.write(`${(error as Error).message}\n`);
      return 2;
    }
  }
  const full = commandOf(root, loaded, values, positionals, output);
  switch (command) {
    case 'json':
      return jsonCommand(full);
    case 'lint':
      return lintCommand(full);
    case 'doctor':
      return doctorCommand(full);
    case 'create-app':
      return buildCommand(full, true);
    case 'build':
      return buildCommand(full, false);
    case 'upgrade-app':
      return upgradeCommand(full);
    case 'i18n':
      return i18nCommand(full);
    case 'releases':
      return pastReleases(full);
    case 'serve':
      return serveCommand(full);
    default:
      output.stderr.write(`Unknown command "${command}".\n\n${HELP}`);
      return 2;
  }
}
