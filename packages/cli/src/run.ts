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

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import {
  checkZone,
  createApp,
  DATA_FOLDER,
  FRAMEWORKS,
  hasNewTemplate,
  upgradeApp,
  writeZone,
  type TFramework,
  type IUpgradedFile,
} from '@tsdocurator/app';
import { lintModel } from '@tsdocurator/core/linker';
import type { IModelDiagnostic, TTranslationState } from '@tsdocurator/core/model';
import { runDoctor } from '@tsdocurator/program';
import { documentHash } from '@tsdocurator/resources';
import { sandboxPage } from '@tsdocurator/runner-protocol';
import {
  contentSources,
  extractCatalog,
  generateSite,
  LATEST,
  readReleases,
  readVersions,
  serveSite,
  versionFolder,
  visibleModel,
  writeSite,
} from '@tsdocurator/site';
import { discoverWorkspace, isAppProject } from '@tsdocurator/workspace';

import { readCatalog, writeCatalog } from './catalogs.ts';
import { ConfigError, loadConfig, type ILoadedConfig } from './config.ts';
import { createModel } from './model.ts';
import {
  factsFolder,
  hasOtherPages,
  isLoopback,
  landingFile,
  protectedFolder,
  siteOptions,
} from './site-options.ts';
import { commitOf } from './release-sources.ts';
import { releasesCommand } from './releases-command.ts';
import { siteVersion, type ISiteVersion } from './site-version.ts';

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
 * @summary What `i18n extract` says about a whole-file translation, by its state, with the hash of the source.
 * @type {Readonly<Record<TTranslationState, (hash: string) => string>>}
 */
const WHOLE_FILE: Readonly<Record<TTranslationState, (hash: string) => string>> = {
  /** The source did not change. */
  current: () => ' is up to date.',
  /** The source changed. */
  outdated: (hash) =>
    ` is older than its source. Check it, then set sourceHash: "${hash}" in its front matter.`,
  /** The front matter has no hash. */
  unknown: (hash) =>
    `. To know when its source changes, set sourceHash: "${hash}" in its front matter.`,
};

/**
 * @summary The text of `tsdocurator --help`.
 * @type {string}
 */
const HELP = `Usage: tsdocurator <command> [root] [options]

Commands:
  json                  Write the linked documentation model as JSON.
  lint                  Print the problems of the build and of the lint rules.
  doctor                Check the workspace and each config before a build.
  build                 Write the static documentation site, or the docs of a
                        framework project (--app).
  create-app            Write a new project that shows the docs in a single-page
                        app (--framework). It is yours to change.
  upgrade-app           Bring the changes of a newer template into that project. Your
                        changes stay. It names each file that needs a decision.
  i18n extract          Write the translation catalog of each target locale:
                        new parts, changed parts (stale) and removed parts.
  releases              List the past releases from git, npm and GitHub, and the ones
                        that have docs. It writes nothing.
  releases build [v...] Build the docs of past releases from their commits: the ones
                        that the config chooses, or the versions that you name.
  serve [folder]        Serve a built site on 127.0.0.1. Default folder: docs-out.

Options:
  --out <path>          json: write to this file instead of standard output.
                        build: the output folder. Default: docs-out. A sandbox page
                        for web examples goes to <path>-sandbox.
  --version-name <v>    build: the version, and its folder in the site. Default: the
                        version that the published packages share, else "current".
  --framework <name>    create-app: vue, react, svelte, astro, angular or vanilla
                        (plain TypeScript).
  --app <folder>        create-app: the folder of the new project. Default: docs-app
                        in the root.
                        upgrade-app: the project. Default: docs-app in the root.
                        build, releases: write the docs into this framework project,
                        in place of a static site. Only its generated files change.
  --force               With --app: replace the generated files that you changed.
  --channel <name>      build: write to the folder of a channel, such as canary, and
                        replace the build before it. An empty name is no channel.
  --root <folder>       releases: the workspace root. Default: the current folder.
  --title <text>        build: the title of the site. Default: the name in the
                        root package.json, else "Documentation".
  --port <n>            serve: the port. Default: 4173.
  --locale <locale>     i18n extract: only this target locale.
  --strict              lint: exit with code 1 also for warnings.
  --format <text|json>  lint, releases: the output format. Default: text.
  --workers <n>         The number of worker threads. 0 runs in one thread.
  --typescript <name>   A package name or path of the TypeScript to use. It resolves
                        from the current folder.
  --config <file>       The config file. Default: the first of tsdocurator.config.ts,
                        .mts, .mjs, .js, .json, .yaml and .yml in the root.
  --help                Show this text.

Options on the command line win over the config file.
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
 * @summary The fields of the root `package.json` that the `build` command reads.
 */
interface IRootManifest {
  /** The name of the workspace, for the title of the site. */
  readonly name?: unknown;
  /** The version of the workspace, for a site whose packages have none. */
  readonly version?: unknown;
}

/**
 * @summary The defaults of a build that come from the root `package.json`.
 */
interface IBuildDefaults {
  /** The name of the workspace, when there is one. */
  readonly name?: string;
  /** The version of the workspace, when there is one. */
  readonly version?: string;
}

/**
 * @summary Reads the name and the version of the root `package.json` of a workspace, for a build.
 * @param {string} root The workspace root.
 * @returns {IBuildDefaults} The name and the version.
 */
function rootManifest(root: string): IBuildDefaults {
  let manifest: IRootManifest = {};
  try {
    manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as IRootManifest;
  } catch {
    // A workspace with no root package.json gets the defaults.
  }
  return {
    ...(typeof manifest.name === 'string' && manifest.name !== '' ? { name: manifest.name } : {}),
    ...(typeof manifest.version === 'string' && manifest.version !== ''
      ? { version: manifest.version }
      : {}),
  };
}

/**
 * @summary Returns the output folder of the site.
 * @param {ILoadedConfig} loaded The config.
 * @param {string} [named] The folder of the command line, relative to the current folder.
 * @returns {string} The absolute path.
 */
function outFolder(loaded: ILoadedConfig, named?: string): string {
  return named !== undefined
    ? resolve(named)
    : loaded.config.out !== undefined
      ? resolve(loaded.dir, loaded.config.out)
      : resolve('docs-out');
}

/**
 * @summary Returns the date of the code of a workspace, for the list of the versions.
 * @description
 * It is the date of the commit, so a second build of the same commit gives the same site. For
 * a workspace with no git, it is the date of the build. `SOURCE_DATE_EPOCH` wins over both, as
 * in other build tools.
 * @param {string} root The workspace root.
 * @returns {string} The date, `YYYY-MM-DD`, in UTC.
 */
function codeDate(root: string): string {
  const epoch = process.env['SOURCE_DATE_EPOCH'];
  let time = epoch !== undefined && /^\d+$/.test(epoch) ? Number(epoch) : undefined;
  if (time === undefined) {
    // No signature check: it would start the program that the git config names.
    const git = spawnSync(
      'git',
      ['--no-pager', '-c', 'log.showSignature=false', 'log', '-1', '--format=%ct'],
      { cwd: root, encoding: 'utf8', windowsHide: true },
    );
    const seconds = git.status === 0 ? git.stdout.trim() : '';
    time = /^\d+$/.test(seconds) ? Number(seconds) : Date.now() / 1000;
  }
  return new Date(time * 1000).toISOString().slice(0, 10);
}

/**
 * @summary The message for a command line that names a static site and a framework project.
 * @type {string}
 */
const BOTH_FOLDERS =
  'A framework project has its own folder for the docs, so --app and --out do not work together.';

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
  const place = relative(process.cwd(), app) || '.';
  output.stdout.write(`\n${lead}\n  cd ${place}\n  npm install\n  npm run docs\n`);
  return conflicts === 0 ? 0 : 1;
}

/**
 * @summary Finds a problem in the options of a framework project.
 * @param {string | undefined} app The folder of the project, or `undefined` for a static site.
 * @param {boolean} isNew `true` for `create-app`.
 * @param {string | undefined} framework The framework of the command line.
 * @returns {string | undefined} The message, or `undefined` when the options are good.
 */
function appProblem(
  app: string | undefined,
  isNew: boolean,
  framework: string | undefined,
): string | undefined {
  if (app === undefined) {
    return undefined;
  }
  if (isNew && !FRAMEWORKS.some((each) => each === framework)) {
    return `${framework === undefined ? 'create-app needs a framework' : `There is no template for "${framework}"`}. Use --framework with one of: ${FRAMEWORKS.join(', ')}.`;
  }
  if (isNew && existsSync(app) && readdirSync(app).length > 0) {
    return `The folder ${app} has files. Name a folder that is empty, or not there yet.`;
  }
  return isNew || isAppProject(app)
    ? undefined
    : `${app} is not a framework project of tsdocurator. Make one with "tsdocurator create-app".`;
}

/**
 * @summary Runs one command of the CLI.
 *
 * @description
 * The first argument is the command. The next argument that is not an option is the
 * workspace root (default: the current folder). For `serve`, it is the site folder. The
 * function returns `0` on success, `1` when `lint` finds an error (or a warning with
 * `--strict`), `doctor` finds a problem or `build` cannot write its folder, and `2` for
 * wrong arguments. `serve` returns only when the server stops.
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
  const config = loaded.config;
  const workspace = config.workspace ?? {};
  // A TypeScript named on the command line resolves from the folder where the user runs
  // it; one named in the config resolves from the folder of the config.
  const typescript =
    values.typescript !== undefined
      ? { typescript: values.typescript, typescriptFrom: process.cwd() }
      : config.typescript !== undefined
        ? { typescript: config.typescript, typescriptFrom: loaded.dir }
        : {};
  const discovery = {
    ...(workspace.roles === undefined ? {} : { roles: workspace.roles }),
    ...(workspace.configs === undefined ? {} : { configs: workspace.configs }),
  };
  const workerCount = workers ?? config.workers;
  const landing = landingFile(loaded);
  // The build of a past release has the config of today, but it reads the files of the release.
  const fromRoot = (path: string): string => {
    const here = relative(root, path);
    return (here.startsWith('..') ? relative(loaded.dir, path) : here).split('\\').join('/');
  };
  const options = {
    ...(workerCount === undefined ? {} : { workers: workerCount }),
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
      const found = discoverWorkspace(root, discovery);
      let failed = false;
      output.stdout.write(`Workspace: ${found.manager}, ${found.projects.length} projects.\n`);
      if (loaded.file !== undefined) {
        output.stdout.write(`Config: ${loaded.file}\n`);
      }
      for (const problem of found.diagnostics) {
        failed ||= problem.severity === 'error';
        output.stdout.write(
          `${problem.severity} ${problem.code} ${problem.project ?? ''} ${problem.message}\n`,
        );
      }
      const configs = [
        ...new Set(
          found.projects.flatMap((project) =>
            project.config === undefined || project.role === 'ignored' ? [] : [project.config],
          ),
        ),
      ];
      const findings = runDoctor(
        configs.map((config) => ({
          config: join(found.root, config),
          ...typescript,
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
    case 'create-app':
    case 'build': {
      const manifest = rootManifest(root);
      const named = values['version-name'] ?? config.version;
      const channel = (values.channel ?? config.channel) || undefined;
      const isNew = command === 'create-app';
      const app =
        values.app !== undefined ? resolve(values.app) : isNew ? join(root, 'docs-app') : undefined;
      const problem =
        app !== undefined && values.out !== undefined
          ? BOTH_FOLDERS
          : appProblem(app, isNew, values.framework);
      if (problem !== undefined) {
        output.stderr.write(`${problem}\n`);
        return 2;
      }
      const out = app === undefined ? outFolder(loaded, values.out) : join(app, DATA_FOLDER);
      let fromConfig;
      let closed: string | undefined;
      try {
        versionFolder(channel ?? named ?? 'current');
        // The whole folder of a framework project can go to a web server, also its public folder.
        closed = protectedFolder(loaded, app ?? out);
        if (closed !== undefined && hasOtherPages(closed, app !== undefined)) {
          output.stderr.write(
            `The folder ${closed} has the protected pages of ${app === undefined ? 'a framework project' : 'a static site'}, and this build would remove them. Each one needs its own folder: remove "signIn.out" from the config, or use another config.\n`,
          );
          return 2;
        }
        fromConfig = await siteOptions(loaded);
      } catch (error) {
        if (error instanceof ConfigError || error instanceof RangeError) {
          output.stderr.write(`${error.message}\n`);
          return 2;
        }
        throw error;
      }
      if (app !== undefined && !isNew && !values.force) {
        try {
          checkZone(app);
        } catch (error) {
          output.stderr.write(`${(error as Error).message}\n`);
          return 1;
        }
      }
      const title = values.title ?? config.title ?? manifest.name;
      const model = await createModel(root, options);
      for (const problem of model.diagnostics.filter((each) => each.severity === 'error')) {
        const place = problem.file ?? problem.project;
        output.stderr.write(
          `error: ${place === undefined ? '' : `${place}: `}${problem.message}\n`,
        );
      }
      // A site with no symbol would replace a good one, for example when TypeScript is missing.
      if (
        model.projects.some((project) => project.status === 'failed') &&
        !model.projects.some((project) => project.status === 'documented')
      ) {
        output.stderr.write('No package could be read, so the site stays as it is.\n');
        return 1;
      }
      let found: ISiteVersion;
      try {
        found =
          named === undefined
            ? siteVersion(model.projects, {
                ...(manifest.version === undefined ? {} : { root: manifest.version }),
                ...(config.versionPackage === undefined ? {} : { package: config.versionPackage }),
              })
            : { version: named };
        versionFolder(channel ?? found.version);
      } catch (error) {
        output.stderr.write(`${(error as Error).message}\n`);
        return 2;
      }
      const { version, warning } = found;
      const warn = (message: string): unknown => output.stderr.write(`warning: ${message}\n`);
      const { source, ...siteConfig } = fromConfig.options;
      const commit = source?.url.includes('{commit}') === true ? commitOf(root, 'HEAD') : undefined;
      const hasSource =
        source !== undefined && (commit !== undefined || !source.url.includes('{commit}'));
      if (source !== undefined && !hasSource) {
        warn(
          'site.source: the workspace has no commit in git, so the pages have no links to the source. Use a branch in place of {commit}.',
        );
      }
      const versions = readVersions(out, warn);
      const site = generateSite(model, {
        ...siteConfig,
        ...(hasSource
          ? { source: { ...source, ...(commit === undefined ? {} : { commit }) } }
          : {}),
        ...(app === undefined ? {} : { output: 'records' }),
        version,
        ...(channel === undefined ? {} : { channel }),
        date: codeDate(root),
        versions,
        ...(closed === undefined ? {} : { protectedVersions: readVersions(closed, warn) }),
        releases: readReleases(factsFolder(loaded, out, closed), warn),
        ...(title === undefined ? {} : { title }),
      });
      try {
        const inRoot = (copies: ReadonlyMap<string, string>): ReadonlyMap<string, string> =>
          // The logo and the favicon have an absolute path already.
          new Map([...copies].map(([path, file]) => [path, resolve(root, file)] as const));
        // First, so the public site never asks for a page that the content server does not have yet.
        if (closed !== undefined && site.protectedPart !== undefined) {
          const { files, copies } = site.protectedPart;
          const count = writeSite(files, closed, {
            replace: [site.folder],
            copies: inRoot(copies),
          });
          output.stderr.write(
            `Wrote ${count} protected files to ${closed}. Give them only to the content server, never to a public web server.\n`,
          );
        }
        const copies = inRoot(site.copies);
        if (app !== undefined && isNew) {
          const framework = values.framework as TFramework;
          const files = createApp({ app, root, framework, title: title ?? 'Documentation' });
          output.stderr.write(`Wrote a ${framework} project (${files.length} files) to ${app}.\n`);
        }
        const count =
          app === undefined
            ? writeSite(site.files, out, { replace: [site.folder, LATEST], copies })
            : writeZone(site, { app, copies, versions, isForced: values.force });
        output.stderr.write(`Wrote ${count} files to ${app ?? out}.\n`);
        const sandbox = fromConfig.options.playground?.sandbox;
        // The runner gives the page on the computer of the reader.
        if (sandbox !== undefined && !isLoopback(sandbox)) {
          // Never in the site: on the origin of the docs, a program could read their storage (R-22).
          // The folder "public" of a framework project is a part of its site.
          const folder = `${app ?? out}-sandbox`;
          writeSite(new Map([['index.html', sandboxPage(sandbox)]]), folder);
          output.stderr.write(`Wrote the sandbox page to ${folder}. Put it at ${sandbox}\n`);
        }
        for (const each of [
          ...(warning === undefined ? [] : [warning]),
          ...fromConfig.warnings,
          ...site.warnings,
        ]) {
          warn(each);
        }
        if (app !== undefined && hasNewTemplate(app)) {
          output.stderr.write(
            `This tsdocurator has a newer template for ${app}. "tsdocurator upgrade-app" brings its changes and keeps yours.\n`,
          );
        }
        if (app !== undefined && isNew) {
          const place = relative(process.cwd(), app) || '.';
          output.stdout.write(
            `\nThe project is ready. Next:\n  cd ${place}\n  npm install\n  npm run dev\nIts README.md says which files are yours.\n`,
          );
        }
      } catch (error) {
        output.stderr.write(`${(error as Error).message}\n`);
        return 1;
      }
      return 0;
    }
    case 'upgrade-app': {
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
    case 'i18n': {
      if (positionals[1] !== 'extract') {
        output.stderr.write(
          `Unknown i18n command "${positionals[1] ?? ''}". Use "tsdocurator i18n extract".\n`,
        );
        return 2;
      }
      const targets = config.locales?.targets ?? [];
      const locales = values.locale === undefined ? targets : [values.locale];
      if (locales.length === 0) {
        output.stderr.write(
          'The config has no target locales. Set "locales.targets", or give --locale.\n',
        );
        return 2;
      }
      const model = visibleModel(await createModel(root, options), config.visibility ?? 'all');
      for (const locale of locales) {
        const sources = contentSources(model, locale);
        let before;
        try {
          before = readCatalog(loaded, locale);
        } catch (error) {
          output.stderr.write(`${(error as Error).message}\n`);
          return 2;
        }
        const report = extractCatalog(before, locale, sources);
        const file = writeCatalog(loaded, report.catalog);
        output.stdout.write(
          `${locale}: ${report.translated} of ${sources.length} parts translated, ${report.added.length} new, ${report.stale.length} stale, ${report.obsolete.length} obsolete. Wrote ${file}.\n`,
        );
        for (const key of report.obsolete) {
          output.stdout.write(`  obsolete: ${key} (the site no longer has it; the entry stays)\n`);
        }
        for (const resource of model.resources ?? []) {
          const file = resource.translations[locale];
          if (file !== undefined) {
            const hash = documentHash(resource.title, resource.body);
            output.stdout.write(`  whole file: ${file.path}${WHOLE_FILE[file.state](hash)}\n`);
          }
        }
      }
      return 0;
    }
    case 'releases': {
      const app = values.app === undefined ? undefined : resolve(values.app);
      const problem =
        app !== undefined && values.out !== undefined
          ? BOTH_FOLDERS
          : appProblem(app, false, undefined);
      if (problem !== undefined) {
        output.stderr.write(`${problem}\n`);
        return 2;
      }
      const title = values.title ?? config.title ?? rootManifest(root).name;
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
    case 'serve': {
      const port = values.port === undefined ? 4173 : Number(values.port);
      if (!Number.isInteger(port) || port < 0 || port > 65535) {
        output.stderr.write('--port must be a whole number from 0 to 65535.\n');
        return 2;
      }
      const server = await serveSite(resolve(rootArgument ?? 'docs-out'), { port });
      output.stdout.write(`Serving at ${server.url}. Press Ctrl+C to stop.\n`);
      await new Promise((done) => server.server.once('close', done));
      return 0;
    }
    default:
      output.stderr.write(`Unknown command "${command}".\n\n${HELP}`);
      return 2;
  }
}
