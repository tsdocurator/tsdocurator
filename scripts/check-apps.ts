/**
 * @fileoverview
 * @summary Checks the framework projects in Chrome: each one has the same pages and the same features as the static site.
 * @description
 * The script makes a static site and a project for each framework from the same code, with two
 * versions and two languages. It installs, builds and serves each project as a user does:
 *
 * ```text
 *   the pnpm fixture --+--> docs-out/                             serveSite
 *                      +--> vanilla/  install, vite build     vite preview
 *                      +--> vue/, react/, svelte/             the same
 *                      +--> astro/    install, astro build    astro preview
 *                      +--> angular/  install, ng build       vite preview
 * ```
 *
 * | Check     | Is good when                                                                       |
 * | --------- | ---------------------------------------------------------------------------------- |
 * | pages     | every element, attribute, text and address is the same as on the static site        |
 * | features  | the search, the cards, the themes, the playground, the versions, the languages work |
 * | folder    | the features work in a folder of a server with no rules, as the README says         |
 * | history   | back, forward, reload, sections and missing addresses work                          |
 * | axe       | no violation of WCAG 2.2 A and AA                                                   |
 * | ownership | a second build changes only the generated zone, and does not replace a changed file |
 * | sign-in   | the protected pages, the session and the log-out work as on the static site         |
 * | update    | `upgrade-app` brings a newer template, and keeps the changes of the user            |
 *
 * The install needs the network. `--keep` uses the projects of the last run again.
 *
 * `--workspace` takes the code of another workspace, such as WebKrnl. The script does not change
 * that workspace, so there is one version, and only the pages are checked.
 *
 * @example
 * Check every framework, then one of them again
 * ```bash
 * node scripts/check-apps.ts
 * node scripts/check-apps.ts --keep --framework vue
 * ```
 *
 * @example
 * Check the docs of WebKrnl in every framework
 * ```bash
 * node scripts/check-apps.ts --workspace ../web/WebKrnl
 * ```
 * @author MathAid
 */

// The functions that run in the page use the DOM types.
/// <reference lib="dom" />
/// <reference lib="dom.iterable" />

import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import type { Browser, BrowserContext, Page } from 'playwright-core';

import { CODE_FOLDER, DATA_FOLDER, FRAMEWORKS } from '../packages/app/src/index.ts';
import { installedPnpmFixture, TYPESCRIPT_FROM } from '../packages/cli/test/helpers.ts';
import { serveRunner } from '../packages/runner/src/index.ts';
import { pagePaths, serveSite, type IVersionRecord } from '../packages/site/src/index.ts';
import { axeSource, launchChrome, NO_FONTS, runAxe } from './page-checks.ts';
import {
  checkProblems,
  checkReader,
  complete as completePage,
  PLAN,
  QUEUE as PUBLIC_PAGE,
  signIn,
  startServers,
  SUM,
  type IReport,
  type IServers,
} from './sign-in-checks.ts';
import { programOf, ROOT } from './workspace-packages.ts';

/** The pages of the fixture to compare: one of each kind. The paths are relative to `1.1.0/en/`. */
const PAGES: readonly string[] = [
  'index.html',
  'api/@fx/lib-barrels/index.html',
  'api/@fx/lib-barrels/PriorityQueue.html',
  'api/@fx/lib-flat/math/sum.html',
  'api/@fx/lib-barrels/~use/PriorityQueue.html',
  'guide/local-server.html',
  'resources/docs/GUIDE.html',
  'resources.html',
  'tree.html',
  'deprecated.html',
  'index-all.html',
];

/** The command `tsdocurator`. */
const CLI = programOf(join(ROOT, 'packages', 'cli'));

/** The port of the runner. The pages have its address, so it cannot change after the build. */
const RUNNER_PORT = 4286;

/** The page with an example that imports nothing, and the example. */
const EXAMPLE = {
  /** The page. */
  page: '1.1.0/en/api/@fx/lib-barrels/collections/index.html',
  /** The id of the example. */
  id: 'example-packages-lib-barrels-src-collections-examples-md-an-example-with-no-marker',
} as const;

/** The page that only the newest version has. */
const TWICE = '1.1.0/en/api/@fx/lib-flat/math/twice.html';

/** The page of the checks of the features. */
const QUEUE = '1.1.0/en/api/@fx/lib-barrels/PriorityQueue.html';

/** The folder of the server with no rules. */
const FOLDER = '/sub/';

/** The most parts of the check that run at the same time. More would make the pages too slow. */
const AT_ONCE = 5;

/** The script of Vite in a project. */
const VITE = 'node_modules/vite/bin/vite.js';

/**
 * @summary How the check builds and serves the projects of a framework.
 */
interface ITools {
  /** The arguments of Node.js for a build. */
  readonly build: readonly string[];
  /** The arguments of Node.js that serve the build. */
  readonly preview: readonly string[];
  /** What a user changes to put the app in a folder of a server with no rules: by file, the old and the new text. */
  readonly inFolder: Readonly<Record<string, ReadonlyArray<readonly [from: string, to: string]>>>;
  /** More arguments of that build. */
  readonly folderArgs: readonly string[];
  /** `true` when the page is in the query of the address there. */
  readonly isQuery: boolean;
}

/** The change of the routing for a server with no rules. */
const TO_QUERY = ['data-routing="history"', 'data-routing="query"'] as const;

/** The tools of the frameworks on Vite. */
const ON_VITE: ITools = {
  build: [VITE, 'build'],
  preview: [VITE, 'preview', '--strictPort'],
  inFolder: { 'index.html': [TO_QUERY] },
  // A relative base: the app works in every folder.
  folderArgs: ['--base', './', '--outDir', 'dist-folder'],
  isQuery: true,
};

/** The tools of the other frameworks. */
const OTHER_TOOLS: Readonly<Partial<Record<string, ITools>>> = {
  /** Each page has a document, so the routing stays. */
  astro: {
    build: ['node_modules/astro/bin/astro.mjs', 'build'],
    preview: ['node_modules/astro/bin/astro.mjs', 'preview'],
    inFolder: { 'astro.config.ts': [["base: '/'", `base: '${FOLDER}'`]] },
    folderArgs: ['--outDir', 'dist-folder'],
    isQuery: false,
  },
  /** The builder of Angular reads the folder from its config. */
  angular: {
    build: ['node_modules/@angular/cli/bin/ng.js', 'build'],
    preview: [VITE, 'preview', '--strictPort'],
    inFolder: {
      'index.html': [TO_QUERY, ['src="/tsdocurator-data', `src="${FOLDER}tsdocurator-data`]],
      'angular.json': [
        ['"deployUrl": "/"', `"deployUrl": "${FOLDER}"`],
        ['"base": "dist"', '"base": "dist-folder"'],
      ],
    },
    folderArgs: [],
    isQuery: true,
  },
};

/** `false` for the docs of `--workspace`, which have one version. */
let hasVersions = true;

/** The names of the checks that fail. */
const failures: string[] = [];

/**
 * @summary Writes the result of one check.
 * @param {string} name The check.
 * @param {boolean} ok `true` when it passes.
 * @param {unknown} [detail] What the check found, for a check that fails.
 * @returns {void}
 */
function record(name: string, ok: boolean, detail: unknown = ''): void {
  if (!ok) {
    failures.push(name);
  }
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === '' ? '' : `\n     ${String(detail)}`}`,
  );
}

/**
 * @summary Compares two values as JSON.
 * @param {string} name The check.
 * @param {unknown} actual The value that the check found.
 * @param {unknown} expected The value that is good.
 * @returns {void}
 */
function same(name: string, actual: unknown, expected: unknown): void {
  const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)];
  record(name, a === b, `found ${a}, expected ${b}`);
}

/**
 * @summary Returns the tools of a framework.
 * @param {string} framework The framework.
 * @returns {ITools} The tools.
 */
function toolsOf(framework: string): ITools {
  return OTHER_TOOLS[framework] ?? ON_VITE;
}

/**
 * @summary Picks the frameworks to check in a folder too: one on Vite, and each one with tools of its own.
 * @param {readonly string[]} frameworks The frameworks of the check.
 * @returns {string[]} The frameworks.
 */
function folderFrameworks(frameworks: readonly string[]): string[] {
  const first = frameworks.find((each) => toolsOf(each) === ON_VITE);
  return frameworks.filter((each) => each === first || toolsOf(each) !== ON_VITE);
}

/**
 * @summary Runs tasks, a few at the same time.
 * @param {readonly (() => Promise<void>)[]} tasks The tasks, the first one first.
 * @param {number} limit The most tasks at the same time.
 * @returns {Promise<void>} Resolves when all the tasks are done.
 */
async function runTasks(tasks: ReadonlyArray<() => Promise<void>>, limit: number): Promise<void> {
  const rest = [...tasks];
  await Promise.all(
    Array.from({ length: limit }, async () => {
      for (let task = rest.shift(); task !== undefined; task = rest.shift()) {
        await task();
      }
    }),
  );
}

/**
 * @summary A program that the script started, with its output.
 */
interface IStarted {
  /** The program. */
  readonly child: ChildProcess;
  /** Resolves with the exit code. */
  readonly done: Promise<number>;
  /** Returns the output until now. */
  readonly output: () => string;
}

/**
 * @summary Starts Node.js in a folder.
 * @param {string} folder The folder.
 * @param {readonly string[]} args The script and its arguments.
 * @returns {IStarted} The program.
 */
function startNode(folder: string, args: readonly string[]): IStarted {
  return watched(spawn(process.execPath, args, { cwd: folder, windowsHide: true }));
}

/**
 * @summary Keeps the output of a program that runs.
 * @param {ChildProcess} child The program.
 * @returns {IStarted} The program, with its output.
 */
function watched(child: ChildProcess): IStarted {
  let text = '';
  child.stdout?.on('data', (part: Buffer) => (text += part.toString()));
  child.stderr?.on('data', (part: Buffer) => (text += part.toString()));
  return {
    child,
    done: new Promise((done) => child.once('close', (code) => done(code ?? 1))),
    output: () => text,
  };
}

/**
 * @summary Waits for the end of a program, and fails with its output.
 * @param {string} name The program, for the message.
 * @param {IStarted} started The program.
 * @returns {Promise<void>}
 */
async function complete(name: string, started: IStarted): Promise<void> {
  const code = await started.done;
  if (code !== 0) {
    throw new Error(`"${name}" failed with exit code ${code}:\n${started.output()}`);
  }
}

/**
 * @summary Runs a command of npm in a folder to its end, as a user does.
 * @param {string} folder The folder.
 * @param {string} command The command.
 * @returns {Promise<void>}
 */
function shell(folder: string, command: string): Promise<void> {
  // npm is a command file on Windows, which only a shell can start.
  const child = spawn(command, { cwd: folder, shell: true, windowsHide: true });
  return complete(`${command} in ${folder}`, watched(child));
}

/**
 * @summary Hashes the files of a folder. The installed packages and the build output are not in it.
 * @param {string} folder The folder.
 * @returns {Map<string, string>} The hashes, by path.
 */
function hashes(folder: string): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!['node_modules', 'dist', 'dist-folder', '.astro', '.angular'].includes(entry.name)) {
          walk(path);
        }
      } else {
        files.set(
          relative(folder, path).split('\\').join('/'),
          createHash('sha256').update(readFileSync(path)).digest('hex'),
        );
      }
    }
  };
  walk(folder);
  return files;
}

/**
 * @summary Starts the CLI in its own process.
 * @param {readonly string[]} args The arguments.
 * @returns {IStarted} The process.
 */
function cli(args: readonly string[]): IStarted {
  return startNode(resolve('.'), [CLI, ...args]);
}

/**
 * @summary Runs the CLI to its end, and fails when it fails.
 * @param {readonly string[]} args The arguments.
 * @returns {Promise<void>}
 */
function build(args: readonly string[]): Promise<void> {
  return complete(`tsdocurator ${args.join(' ')}`, cli(args));
}

/**
 * @summary Checks who owns which file: builds the docs of a project again, as they are, after a change of the user, and with `--force`.
 * @param {string} name The framework.
 * @param {string} app The project.
 * @param {readonly string[]} next The arguments of the build.
 * @param {boolean} isWhole `true` for the parts that do not depend on the framework too: the refused build and `--force`.
 * @returns {Promise<void>}
 */
async function checkOwnership(
  name: string,
  app: string,
  next: readonly string[],
  isWhole: boolean,
): Promise<void> {
  appendFileSync(join(app, 'src/style.css'), '\n.my-rule {\n  color: red;\n}\n');
  const before = hashes(app);
  await build(next);
  const after = hashes(app);
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter(
    (path) => before.get(path) !== after.get(path),
  );
  const zone = [`${CODE_FOLDER}/`, `${DATA_FOLDER}/`];
  same(
    `${name}: a second build changes only the generated zone`,
    [changed.length > 0, changed.filter((path) => !zone.some((part) => path.startsWith(part)))],
    [true, []],
  );
  if (!isWhole) {
    return;
  }
  appendFileSync(join(app, CODE_FOLDER, 'client.js'), '// my change\n');
  const edited = hashes(app);
  const refused = cli(next);
  const code = await refused.done;
  same(
    `${name}: a build does not replace a generated file with a change, and names it`,
    [code, refused.output().includes(`${CODE_FOLDER}/client.js`), [...hashes(app)]],
    [1, true, [...edited]],
  );
  await build([...next, '--force']);
  same(`${name}: --force replaces it`, [...hashes(app)], [...after]);
}

/** The version of the docs of `--workspace`. */
const OTHER_VERSION = '1.0.0';

/**
 * @summary Installs the packages of a project: from the cache of npm, else from the network.
 * @param {string} app The project.
 * @returns {Promise<void>}
 */
async function install(app: string): Promise<void> {
  const command = 'npm install --no-package-lock --no-audit --no-fund --loglevel=error';
  try {
    await shell(app, `${command} --prefer-offline`);
  } catch {
    // The cache of npm can have an old list of versions, without the ones that a package needs.
    await shell(app, `${command} --prefer-online`);
  }
}

/**
 * @summary Makes the static site and the projects of another workspace, and builds the projects.
 * @param {string} workspace The root of the workspace. The script writes nothing in it.
 * @param {string} out The folder of the check.
 * @param {readonly string[]} frameworks The frameworks.
 * @returns {Promise<void>}
 */
async function makeOthers(
  workspace: string,
  out: string,
  frameworks: readonly string[],
): Promise<void> {
  const common = [workspace, '--version-name', OTHER_VERSION];
  await build(['build', ...common, '--out', join(out, 'site')]);
  for (const framework of frameworks) {
    // One at a time: a big workspace needs much memory.
    const app = join(out, framework);
    await build(['create-app', ...common, '--framework', framework, '--app', app]);
  }
  await runTasks(
    frameworks.map((framework) => async () => {
      await install(join(out, framework));
      await shell(join(out, framework), 'npm run build');
    }),
    AT_ONCE,
  );
}

/**
 * @summary Picks pages of a site to compare: the first ones, and more at equal distances.
 * @param {string} site The folder of the site.
 * @returns {string[]} The paths.
 */
function pickPages(site: string): string[] {
  const record = JSON.parse(
    readFileSync(join(site, OTHER_VERSION, 'data', 'version.json'), 'utf8'),
  ) as IVersionRecord;
  const paths = pagePaths(record.pages).map(
    (path) => `${OTHER_VERSION}/${record.locales[0]}/${path}`,
  );
  const step = Math.max(1, Math.floor(paths.length / 25));
  return paths.filter((path, index) => path.split('/').length === 3 || index % step === 0);
}

/**
 * @summary Makes the static site and the projects, installs and builds the projects, and checks who owns which file.
 * @description
 * The projects do not need each other, so some of their builds run at the same time:
 *
 * ```text
 *   version 1.0.0          the code changes      version 1.1.0
 *   site, each project --> (all of them wait) --> site, each project --> build
 *                      +-> install ------------------------------------> (waits)
 * ```
 *
 * @param {string} out The folder of the check.
 * @param {readonly string[]} frameworks The frameworks.
 * @returns {Promise<void>}
 */
async function makeProjects(out: string, frameworks: readonly string[]): Promise<void> {
  const fixture = installedPnpmFixture();
  const config = join(fixture.dir, 'check.config.json');
  writeFileSync(
    config,
    JSON.stringify({
      title: 'Fixture',
      locales: { targets: ['fr'] },
      playground: { server: `ws://127.0.0.1:${RUNNER_PORT}` },
    }),
  );
  const common = [
    ...[fixture.dir, '--config', config, '--workers', '0'],
    ...['--typescript', join(TYPESCRIPT_FROM, 'node_modules', 'typescript')],
  ];
  const site = ['build', ...common, '--out', join(out, 'site'), '--version-name'];
  try {
    await runTasks(
      [
        () => build([...site, '1.0.0']),
        ...frameworks.map(
          (framework) => () =>
            build([
              ...['create-app', ...common, '--version-name', '1.0.0'],
              ...['--framework', framework, '--app', join(out, framework)],
            ]),
        ),
      ],
      AT_ONCE,
    );
    appendFileSync(
      join(fixture.dir, 'packages/lib-flat/src/math.ts'),
      '\n/** Doubles a number. */\nexport function twice(value: number): number {\n  return value * 2;\n}\n',
    );
    await runTasks(
      [
        () => build([...site, '1.1.0']),
        ...frameworks.map((framework, index) => async () => {
          const app = join(out, framework);
          await Promise.all([
            install(app),
            checkOwnership(
              framework,
              app,
              ['build', ...common, '--version-name', '1.1.0', '--app', app],
              index === 0,
            ),
          ]);
          await shell(app, 'npm run build');
        }),
      ],
      AT_ONCE,
    );
  } finally {
    fixture.remove();
  }
  await runTasks(
    folderFrameworks(frameworks).map(
      (framework) => () => buildInFolder(framework, join(out, framework)),
    ),
    AT_ONCE,
  );
}

/**
 * @summary Builds a project for a folder of a server with no rules, with the changes that its README tells. The project is the same after that.
 * @param {string} framework The framework.
 * @param {string} app The project.
 * @returns {Promise<void>}
 */
async function buildInFolder(framework: string, app: string): Promise<void> {
  const { build: args, inFolder, folderArgs } = toolsOf(framework);
  const before = new Map<string, string>();
  for (const [path, changes] of Object.entries(inFolder)) {
    const text = readFileSync(join(app, path), 'utf8');
    before.set(path, text);
    let next = text;
    for (const [from, to] of changes) {
      if (!next.includes(from)) {
        throw new Error(`${path} of ${framework} does not have ${from}`);
      }
      next = next.replace(from, to);
    }
    writeFileSync(join(app, path), next);
  }
  await complete(`${framework}, for a folder`, startNode(app, [...args, ...folderArgs]));
  for (const [path, text] of before) {
    writeFileSync(join(app, path), text);
  }
}

/**
 * @summary A server of the check.
 */
interface IServer {
  /** The address, with `/` at the end. */
  readonly url: string;
  /** Stops the server. */
  readonly close: () => Promise<void>;
}

/**
 * @summary Serves a built project with the server of its tools, as `npm run preview` does.
 * @param {string} framework The framework.
 * @param {string} app The project.
 * @returns {Promise<IServer>} The server.
 */
async function previewApp(framework: string, app: string): Promise<IServer> {
  const probe = createServer();
  await new Promise<void>((done) => probe.listen(0, '127.0.0.1', done));
  const { port } = probe.address() as AddressInfo;
  await new Promise((done) => probe.close(done));
  const started = startNode(app, [
    ...toolsOf(framework).preview,
    ...['--port', String(port), '--host', '127.0.0.1'],
  ]);
  const url = `http://127.0.0.1:${port}/`;
  for (let count = 0; count < 100; count += 1) {
    if (
      await fetch(url).then(
        (response) => response.ok,
        () => false,
      )
    ) {
      return {
        url,
        close: async () => {
          started.child.kill();
          await started.done;
        },
      };
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  started.child.kill();
  throw new Error(`The server did not start in ${app}:\n${started.output()}`);
}

/**
 * @summary Serves files under {@linkcode FOLDER} with no rule for the addresses, as GitHub Pages does. A missing file gives `404.html`.
 * @param {string} folder The folder.
 * @returns {Promise<IServer>} The server.
 */
async function plainServer(folder: string): Promise<IServer> {
  const types: Readonly<Record<string, string>> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
  };
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://x');
    const path = decodeURIComponent(pathname)
      .slice(FOLDER.length)
      .replace(/^$|\/$/, (end) => `${end}index.html`);
    const file = join(folder, path);
    if (!pathname.startsWith(FOLDER) || path.includes('..') || !existsSync(file)) {
      const page = join(folder, '404.html');
      response.writeHead(404, { 'content-type': 'text/html' });
      response.end(existsSync(page) ? readFileSync(page) : undefined);
      return;
    }
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'text/plain' });
    response.end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}${FOLDER}`,
    close: async () => {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    },
  };
}

/**
 * @summary The window of an app, with the mark of the check.
 */
interface IMarkedWindow {
  /** `true` until the browser loads another document. */
  isMarked?: true;
  /** The shared object of the scripts of the site. */
  readonly __TDC__?: {
    /** The part of the enhanced layer that saves the appearance. */
    readonly appearance?: object;
  };
}

/**
 * @summary Marks the document of a page. The next document does not have the mark.
 * @param {Page} page The page.
 * @returns {Promise<void>}
 */
function mark(page: Page): Promise<void> {
  return page.evaluate(() => {
    (window as IMarkedWindow).isMarked = true;
  });
}

/**
 * @summary Tells if a page still has the document that {@linkcode mark} marked.
 * @param {Page} page The page.
 * @returns {Promise<boolean>} `true` for the same document.
 */
function isMarked(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as IMarkedWindow).isMarked === true);
}

/**
 * @summary Goes to a page as a click on a link does: with no new document.
 * @param {Page} page The page.
 * @param {string} address The address.
 * @returns {Promise<void>}
 */
async function follow(page: Page, address: string): Promise<void> {
  await page.evaluate((to) => {
    const link = document.createElement('a');
    link.href = to;
    document.body.append(link);
    link.click();
    link.remove();
  }, address);
  await page.waitForURL(address);
}

/**
 * @summary Waits until the parts of a page work.
 * @param {Page} page The page.
 * @returns {Promise<void>}
 */
async function ready(page: Page): Promise<void> {
  // An app has no content before its framework starts.
  await page.locator('#main h1').first().waitFor({ state: 'attached' });
  await page
    .locator(
      // A site with one version has no menu of versions.
      hasVersions
        ? '.tdc-version-picker, html:not([data-prefix])'
        : '.tdc-appearance:not([hidden]), html:not([data-prefix])',
    )
    .first()
    .waitFor({ state: 'attached' });
  await page.waitForFunction(() => {
    const tree = document.getElementById('tdc-tree');
    const hasTree = tree === null || !tree.hidden || tree.getAttribute('data-project') === null;
    // The playground loads after the page, on a page with examples that can run.
    const canRun = document.querySelector('details[data-play]') !== null;
    return hasTree && (!canRun || document.querySelector('.tdc-play') !== null);
  });
}

/**
 * @summary Writes every element of a page as text, with addresses that do not depend on the server.
 * @description The order of the attributes and the space between elements do not count. The wrappers of a framework, `.tdc-part` and `#app`, do not count. Nor does the template of the parts.
 * @param {Page} page The page.
 * @param {readonly string[]} bases The starts of the addresses to remove, the longest first.
 * @returns {Promise<string[]>} One line for each element or text.
 */
function linesOf(page: Page, bases: readonly string[]): Promise<string[]> {
  return page.evaluate((starts) => {
    const names = ['href', 'src', 'action', 'data-search-index', 'data-environment'];
    const lines: string[] = [];
    const place = (value: string): string => {
      const url = value.startsWith('#') ? value : new URL(value, location.href).href;
      const start = starts.find((each) => url.startsWith(each));
      return start === undefined ? url : url.slice(start.length);
    };
    const walk = (node: Node, depth: number): void => {
      if (node instanceof Text) {
        const text = node.data.replace(/\s+/g, ' ').trim();
        if (text !== '') {
          lines.push(`${depth} "${text}"`);
        }
        return;
      }
      if (
        !(node instanceof Element) ||
        node.matches('script, noscript, template#page, #tdc-page-status')
      ) {
        return;
      }
      const isWrapper = node.matches('body, #app, .tdc-part');
      if (!isWrapper) {
        const attributes = [...node.attributes]
          .map(({ name, value }) => `${name}="${names.includes(name) ? place(value) : value}"`)
          .sort();
        lines.push(`${depth} <${[node.localName, ...attributes].join(' ')}>`);
      }
      node.childNodes.forEach((child) => walk(child, isWrapper ? depth : depth + 1));
    };
    walk(document.body, 0);
    const root = document.documentElement;
    for (const name of ['lang', 'dir', 'data-prefix', 'data-version', 'data-page', 'data-build']) {
      lines.push(`${name}=${root.getAttribute(name) ?? ''}`);
    }
    for (const name of ['data-guide', 'data-cards']) {
      lines.push(`${name}=${place(root.getAttribute(name) ?? '')}`);
    }
    lines.push(`title=${document.title}`);
    for (const link of document.head.querySelectorAll('link[rel="canonical"], link[hreflang]')) {
      lines.push(
        `${link.getAttribute('hreflang') ?? 'canonical'}=${place(link.getAttribute('href') ?? '')}`,
      );
    }
    return lines;
  }, bases);
}

/**
 * @summary Reads the pages of the static site, once for all the frameworks.
 * @param {Browser} browser The browser.
 * @param {string} site The address of the static site.
 * @param {readonly string[]} paths The paths of the pages to compare.
 * @returns {Promise<ReadonlyMap<string, readonly string[]>>} The lines of each page, by its path.
 */
async function staticPages(
  browser: Browser,
  site: string,
  paths: readonly string[],
): Promise<ReadonlyMap<string, readonly string[]>> {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const pages = new Map<string, readonly string[]>();
  const rest = [...paths];
  await Promise.all(
    [1, 2, 3].map(async () => {
      const page = await context.newPage();
      for (let path = rest.shift(); path !== undefined; path = rest.shift()) {
        await page.goto(`${site}${path}`);
        await ready(page);
        pages.set(path, await linesOf(page, [site]));
      }
    }),
  );
  await context.close();
  return pages;
}

/**
 * @summary Compares the pages of an app with the pages of the static site.
 * @param {string} name The framework.
 * @param {Browser} browser The browser.
 * @param {ReadonlyMap<string, readonly string[]>} pages The pages of the static site.
 * @param {string} app The address of the app.
 * @returns {Promise<void>}
 */
async function comparePages(
  name: string,
  browser: Browser,
  pages: ReadonlyMap<string, readonly string[]>,
  app: string,
): Promise<void> {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await page.goto(`${app}${[...pages.keys()].find((path) => path.endsWith('/index.html')) ?? ''}`);
  await ready(page);
  await mark(page);
  for (const [path, expected] of pages) {
    await follow(page, `${app}${path}`);
    await ready(page);
    const actual = await linesOf(page, [`${app}tsdocurator-data/`, app]);
    const at = actual.findIndex((line, index) => line !== expected[index]);
    const near = (lines: readonly string[]): string => lines.slice(at, at + 2).join(' | ');
    record(
      `${name}: ${path} is the same as on the static site (${expected.length} lines)`,
      actual.length === expected.length && actual.length > 0 && at < 0,
      `line ${at}: app ${near(actual)}\n     line ${at}: site ${near(expected)}`,
    );
  }
  same(`${name}: all these pages are one document`, await isMarked(page), true);
  await context.close();
}

/**
 * @summary Keeps the problems of the console of a context.
 * @param {BrowserContext} context The context.
 * @returns {string[]} The problems, which grow.
 */
function problemsOf(context: BrowserContext): string[] {
  const problems: string[] = [];
  context.on('weberror', (error) => problems.push(error.error().message));
  context.on('console', (message) => {
    const { url } = message.location();
    if (
      ['error', 'warning'].includes(message.type()) &&
      !/favicon\.ico$|fonts\.(?:googleapis|gstatic)\.com|404\.html$|nowhere/.test(url)
    ) {
      problems.push(`${message.text()} ${url}`);
    }
  });
  return problems;
}

/**
 * @summary Checks the features of an app: the search, the cards, the themes, the history, the versions and the languages.
 * @param {string} name The name of the app.
 * @param {Browser} browser The browser.
 * @param {string} base The address of the app.
 * @param {string} root The start of the address of a page: `base`, or `base` and `?`.
 * @returns {Promise<void>}
 */
async function checkFeatures(
  name: string,
  browser: Browser,
  base: string,
  root: string,
): Promise<void> {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    reducedMotion: 'reduce',
    locale: 'fr-FR',
  });
  context.setDefaultTimeout(10_000);
  const problems = problemsOf(context);
  const page = await context.newPage();
  const place = (): string => page.url().slice(root.length);
  const heading = (): Promise<string> => page.locator('#main h1').innerText();

  await page.goto(base);
  await ready(page);
  same(
    `${name}: the root opens the newest version in the language of the reader`,
    place(),
    '1.1.0/fr/index.html',
  );
  await page.goto(`${root}latest/en/tree.html`);
  await ready(page);
  same(`${name}: latest/ opens the newest version`, place(), '1.1.0/en/tree.html');

  await page.goto(`${root}${QUEUE}`);
  await ready(page);
  await mark(page);
  same(
    `${name}: a deep link opens its page`,
    [await heading(), place()],
    ['PriorityQueue<T>', QUEUE],
  );

  // The search.
  await page.locator('#tdc-search-input').fill('twice');
  const result = page.locator('.tdc-search-list a').first();
  await result.waitFor();
  await page.keyboard.press('Enter');
  await page.waitForURL((url) => url.href.endsWith('twice.html'));
  await page.waitForFunction(() =>
    document.querySelector('#main h1')?.textContent?.includes('twice'),
  );
  await ready(page);
  same(
    `${name}: after a change of page, each block of code has its copy button`,
    await page.locator('#main .tdc-copyable > .tdc-copy').count(),
    await page.locator('#main pre').count(),
  );
  same(
    `${name}: the search opens a page with no load of the document`,
    [place(), await isMarked(page), await page.title()],
    [TWICE, true, 'twice · Fixture'],
  );
  same(
    `${name}: the focus goes to the new page, and a screen reader hears its title`,
    await page.evaluate(() => [
      document.activeElement?.id,
      document.getElementById('tdc-page-status')?.textContent,
    ]),
    ['main', 'twice · Fixture'],
  );
  await page.locator('#tdc-search-input').fill('nothinglikethis');
  await page.waitForFunction(
    () => (document.getElementById('tdc-search-status')?.textContent ?? '') !== '',
  );
  await page.keyboard.press('Enter');
  await page.waitForURL((url) => url.href.includes('index-all.html'));
  same(
    `${name}: a search with no result opens the index`,
    [place(), await isMarked(page)],
    ['1.1.0/en/index-all.html', true],
  );

  // Back and forward, with the scroll position.
  await page.locator('#main').evaluate((main) => (main.scrollTop = 420));
  await page.locator('.tdc-header-links a', { hasText: 'Tree' }).click();
  await page.waitForURL((url) => url.href.endsWith('tree.html'));
  await page.waitForFunction(
    () => document.title.startsWith('Tree') || document.title.startsWith('Hierarchy'),
  );
  const top = await page.locator('#main').evaluate((main) => main.scrollTop);
  await page.goBack();
  await page.waitForFunction(
    () => document.documentElement.getAttribute('data-page') === 'index-all.html',
  );
  const returned = await page.locator('#main').evaluate((main) => main.scrollTop);
  same(
    `${name}: a new page starts at its top, and back returns to the place`,
    [top, returned],
    [0, 420],
  );
  await page.goForward();
  await page.waitForFunction(
    () => document.documentElement.getAttribute('data-page') === 'tree.html',
  );
  same(`${name}: forward works`, [place(), await isMarked(page)], ['1.1.0/en/tree.html', true]);

  // Sections.
  await follow(page, `${root}${QUEUE}#enqueue`);
  await page.waitForFunction(() => document.querySelector(':target') !== null);
  const seen = await page.evaluate(() => {
    const target = document.querySelector(':target') as Element;
    const box = target.getBoundingClientRect();
    return [
      target.id,
      box.top >= 0 && box.top < innerHeight,
      document.querySelectorAll('details.tdc-more[open]').length,
    ];
  });
  same(`${name}: a link to a section shows the section`, seen, ['enqueue', true, 0]);
  const toc = page.locator('.tdc-toc a').last();
  const hash = await toc.getAttribute('href');
  await toc.click();
  same(
    `${name}: a link in "On this page" stays in the page`,
    [place(), await isMarked(page)],
    [`${QUEUE}${hash}`, true],
  );
  await page.goBack();
  same(`${name}: back returns to the section before`, place(), `${QUEUE}#enqueue`);

  // The hover card.
  const symbol = page.locator('#main article a[href*="ICollection.html"]').first();
  await symbol.scrollIntoViewIfNeeded();
  // A scroll hides a card, so the pointer comes after its event.
  await page.waitForTimeout(100);
  await symbol.hover();
  await page.locator('#tdc-card:not([hidden])').waitFor();
  same(
    `${name}: a link shows its hover card`,
    await page.locator('#tdc-card .tdc-card-name').innerText(),
    'ICollection<T>',
  );

  // The theme, which stays on the next page.
  await page.locator('.tdc-choices label', { hasText: 'Dark' }).click();
  await page.locator('.tdc-header-links a').last().click();
  await page.waitForFunction(
    () => document.documentElement.getAttribute('data-page') === 'index-all.html',
  );
  same(
    `${name}: the theme of the Appearance panel stays on the next page`,
    await page.evaluate(() => [
      document.documentElement.getAttribute('data-color-scheme'),
      document.querySelector<HTMLInputElement>('input[data-option="colorScheme"][value="dark"]')
        ?.checked,
    ]),
    ['dark', true],
  );

  // The playground, on the first visit of its page and on the second one.
  const outputs: string[] = [];
  for (const path of [EXAMPLE.page, '1.1.0/en/tree.html', EXAMPLE.page]) {
    await follow(page, `${root}${path}`);
    if (path === EXAMPLE.page) {
      const example = page.locator(`[id="${EXAMPLE.id}"]`);
      await example.evaluate((node) => node.setAttribute('open', ''));
      await example.locator('.tdc-play-runtimes label', { hasText: 'node' }).click();
      await example.locator('.tdc-play-run').click();
      await example.locator('.tdc-play-output code', { hasText: 'marker' }).waitFor();
      outputs.push(await example.locator('.tdc-play-output code').innerText());
    }
  }
  same(
    `${name}: the playground runs an example, also on the second visit`,
    outputs.map((text) => text.trim()),
    ['no marker', 'no marker'],
  );

  // The versions and the languages load the document again, because their scripts are other ones.
  await page.goto(`${root}${TWICE}`);
  await ready(page);
  await page.locator('button.tdc-version').click();
  await page.locator('#tdc-version-menu a', { hasText: '1.0.0' }).click();
  await page.waitForURL((url) => url.href.includes('1.0.0'));
  await page.locator('.tdc-missing-notice').waitFor();
  await page.waitForFunction(() => !location.href.includes('was='));
  same(
    `${name}: the menu of the versions opens the nearest page of the other version, with a note`,
    [place(), await page.locator('.tdc-missing-notice p').innerText()],
    [
      '1.0.0/en/api/@fx/lib-flat/math/index.html',
      '@fx/lib-flat/math/twice is not in this version. This is the nearest page.',
    ],
  );
  await page.locator('.tdc-version-notice').waitFor();
  record(`${name}: an old version says so`, true);
  await page.locator('.tdc-language summary').click();
  await page.locator('.tdc-language a[lang="fr"]').click();
  await page.waitForFunction(() => document.documentElement.lang === 'fr');
  await ready(page);
  same(
    `${name}: the menu of the languages works`,
    place(),
    '1.0.0/fr/api/@fx/lib-flat/math/index.html',
  );

  // A missing address, and the kernel of the enhanced layer.
  await page.goto(`${root}1.1.0/en/nowhere.html`);
  await ready(page);
  same(
    `${name}: a missing address says so`,
    [await heading(), place()],
    ['Page not found', '1.1.0/en/nowhere.html'],
  );
  await page.locator('#main a').first().click();
  await page.waitForFunction(
    () => document.documentElement.getAttribute('data-page') === 'index.html',
  );
  same(
    `${name}: the enhanced layer runs`,
    await page
      .waitForFunction(() => (window as IMarkedWindow).__TDC__?.appearance !== undefined)
      .then(() => true),
    true,
  );

  // The phone: the drawer closes when a link in it opens a page.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${root}${QUEUE}`);
  await ready(page);
  await page.locator('.tdc-header .tdc-menu').click();
  await page.locator('#tdc-nav:target .tdc-side-list a').first().click();
  await page.waitForFunction(() => document.querySelector('#tdc-nav:target') === null);
  record(`${name}: on a phone, a link in the drawer opens its page and closes the drawer`, true);

  const axe = axeSource();
  for (const [size, width] of [
    ['desktop', 1920],
    ['phone', 390],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    same(
      `${name}: axe finds nothing on the ${size}`,
      (await runAxe(page, axe)).map(
        (violation) => `${violation.rule} ${violation.targets.join(' ')}`,
      ),
      [],
    );
  }
  // A user can remove a part of the shell. The main part gets its room, on each size.
  const room: Array<readonly [width: number, parts: number]> = [];
  for (const width of [1920, 1024, 390]) {
    await page.setViewportSize({ width, height: 844 });
    room.push([
      width,
      await page.evaluate(() => {
        document.querySelectorAll('.tdc-sidebar, .tdc-rail').forEach((part) => part.remove());
        const main = document.getElementById('main')?.getBoundingClientRect().width ?? 0;
        const buttons = [...document.querySelectorAll('.tdc-header a[href^="#"]')];
        return main + buttons.filter((button) => button.checkVisibility()).length;
      }),
    ]);
  }
  same(`${name}: the main part takes the room of the parts that a user removed`, room, [
    [1920, 1920],
    [1024, 1024],
    [390, 390],
  ]);
  same(`${name}: the console has no problem`, problems, []);
  await context.close();
}

/**
 * @summary Checks `upgrade-app` on a project that looks as if an older template made it, after a change of the user.
 * @param {string} name The framework.
 * @param {string} app The project, as `create-app` made it. It has the change of the user after the check.
 * @returns {Promise<void>}
 */
async function checkUpgrade(name: string, app: string): Promise<void> {
  const read = (path: string): string => readFileSync(join(app, path), 'utf8');
  const file = join(app, '.tsdocurator/app.json');
  const today = {
    style: read('src/style.css'),
    manifest: read('package.json'),
    record: read(file.slice(app.length)),
  };
  const record = JSON.parse(today.record) as {
    /** The first copy of each file. */
    readonly files: Record<string, string>;
  };
  const older = {
    'src/style.css': `/* older */\n${today.style}`,
    'package.json': today.manifest.replace(/"typescript": "[^"]+"/, '"typescript": "^5.0.0"'),
  };
  Object.assign(record.files, older);
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  writeFileSync(join(app, 'src/style.css'), older['src/style.css']);
  const mine = (text: string): string =>
    text.replace('"scripts": {', '"scripts": {\n    "mine": "node -v",');
  writeFileSync(join(app, 'package.json'), mine(older['package.json']));
  const started = cli(['upgrade-app', '--app', app]);
  const code = await started.done;
  same(
    `${name}: upgrade-app brings the newer template, and keeps the change of the user`,
    [
      code,
      older['package.json'] !== today.manifest && read('src/style.css') === today.style,
      read('package.json') === mine(today.manifest),
      read(file.slice(app.length)) === today.record,
    ],
    [0, true, true, true],
  );
}

/**
 * @summary Makes a project with protected docs, and serves it beside a content server.
 * @param {string} framework The framework.
 * @param {string} out The folder of the check. It has the other project of the framework, with its packages.
 * @returns {Promise<IServers>} The servers.
 */
function serveSignIn(framework: string, out: string): Promise<IServers> {
  const app = join(out, `${framework}-sign-in`);
  for (const folder of [app, `${app}-protected`]) {
    rmSync(folder, { recursive: true, force: true });
  }
  return startServers(async (workspace, config) => {
    await build([
      ...['create-app', workspace, '--config', config, '--framework', framework, '--app', app],
      ...['--workers', '0', '--typescript', join(TYPESCRIPT_FROM, 'node_modules', 'typescript')],
    ]);
    await checkUpgrade(framework, app);
    // The packages are the ones of the other project, so there is no second install.
    symlinkSync(join(out, framework, 'node_modules'), join(app, 'node_modules'), 'junction');
    await complete(`${framework} build`, startNode(app, toolsOf(framework).build));
    return { ...(await previewApp(framework, app)), closed: `${app}-protected` };
  });
}

/**
 * @summary Checks that a sign-in in a project needs no new document, and where the focus goes.
 * @param {BrowserContext} context A new context.
 * @param {IServers} servers The servers.
 * @param {IReport} report Gets the results.
 * @returns {Promise<void>}
 */
async function checkSignInDocument(
  context: BrowserContext,
  { site }: IServers,
  { same: isSame }: IReport,
): Promise<void> {
  const page = await context.newPage();
  const robots = (): Promise<number> => page.locator('meta[name="robots"]').count();
  await page.goto(`${site}${PUBLIC_PAGE}`);
  await page.locator('.tdc-sign-in:visible').waitFor();
  await mark(page);
  await follow(page, `${site}${PLAN}`);
  await page.locator('.tdc-sign-in-open:visible').waitFor();
  isSame('a search engine does not list the page that asks for a sign-in', await robots(), 1);
  await page.locator('.tdc-sign-in-open').click();
  await signIn(page, 'ada');
  await completePage(page);
  isSame(
    'the sign-in shows the page in the same document, and moves the focus to it',
    [
      await page.locator('h1').textContent(),
      await page.evaluate(() => [
        document.activeElement?.id,
        document.querySelector('dialog[open]'),
      ]),
      await robots(),
      await isMarked(page),
    ],
    ['The plan of the year', ['main', null], 0, true],
  );
  await follow(page, `${site}${SUM}`);
  await page.locator('h1', { hasText: 'sum' }).waitFor();
  isSame(
    'the next protected page needs no document and no sign-in, and has its module tree',
    [
      await page.locator('html[data-complete]').count(),
      await page
        .locator('#tdc-tree a')
        .count()
        .then((count) => count > 0),
      await isMarked(page),
    ],
    [1, true, true],
  );
  await page.goBack();
  await page.locator('h1', { hasText: 'The plan of the year' }).waitFor();
  await page.goBack();
  await page.locator('h1', { hasText: 'PriorityQueue' }).waitFor();
  isSame(
    'the public page that the reader saw before the sign-in is complete now',
    [
      (await page.locator('.tdc-packages .tdc-more-list').textContent())?.includes('@fx/lib-flat'),
      await isMarked(page),
    ],
    [true, true],
  );
}

/**
 * @summary Checks the sign-in of a project of each framework.
 * @param {Browser} browser The browser.
 * @param {string} framework The framework.
 * @param {string} out The folder of the check.
 * @returns {Promise<void>}
 */
async function checkSignIn(browser: Browser, framework: string, out: string): Promise<void> {
  const report: IReport = {
    record: (name, ok, detail) =>
      record(`${framework}, sign-in: ${name}`, ok, JSON.stringify(detail)),
    same: (name, actual, expected) => same(`${framework}, sign-in: ${name}`, actual, expected),
  };
  const servers = await serveSignIn(framework, out);
  try {
    // The first check ends every session, so the others come after it.
    for (const check of [checkReader, checkProblems, checkSignInDocument]) {
      const context = await browser.newContext({ reducedMotion: 'reduce' });
      context.setDefaultTimeout(10_000);
      try {
        await check(context, servers, report);
      } catch (error) {
        report.record(check.name, false, (error as Error).message);
      } finally {
        await context.close();
      }
    }
  } finally {
    await servers.close();
  }
}

/**
 * @summary Runs the check.
 * @returns {Promise<number>} The exit code.
 */
async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      out: { type: 'string', default: '.apps-check' },
      framework: { type: 'string', multiple: true },
      keep: { type: 'boolean', default: false },
      workspace: { type: 'string' },
    },
  });
  let since = Date.now();
  const lap = (name: string): void => {
    console.log(`     ${((Date.now() - since) / 1000).toFixed(1)} s: ${name}`);
    since = Date.now();
  };
  const out = resolve(values.out);
  const frameworks = values.framework ?? [...FRAMEWORKS];
  if (!values.keep) {
    for (const name of ['site', ...frameworks]) {
      rmSync(join(out, name), { recursive: true, force: true });
    }
    mkdirSync(out, { recursive: true });
    await (values.workspace === undefined
      ? makeProjects(out, frameworks)
      : makeOthers(resolve(values.workspace), out, frameworks));
    lap('make, install and build the projects, and check who owns the files');
  }
  const isFixture = values.workspace === undefined;
  hasVersions = isFixture;
  const paths = isFixture
    ? [...PAGES.map((path) => `1.1.0/en/${path}`), 'versions.html']
    : pickPages(join(out, 'site'));
  const site = await serveSite(join(out, 'site'), { port: 0 });
  const folders = isFixture ? folderFrameworks(frameworks) : [];
  const servers = await Promise.all([
    ...frameworks.map((framework) => previewApp(framework, join(out, framework))),
    ...folders.map((framework) => plainServer(join(out, framework, 'dist-folder'))),
  ]);
  const runner = isFixture
    ? await serveRunner({
        port: RUNNER_PORT,
        origins: servers.map(({ url }) => new URL(url).origin),
        maxRuns: servers.length + 1,
      })
    : undefined;
  const browser = await launchChrome([NO_FONTS]);
  try {
    const pages = await staticPages(browser, site.url, paths);
    await runTasks(
      [
        ...servers.map(({ url }, index) => async () => {
          const framework = frameworks[index];
          if (framework === undefined) {
            const other = folders[index - frameworks.length] as string;
            const root = toolsOf(other).isQuery ? `${url}?` : url;
            await checkFeatures(`${other} in a folder`, browser, url, root);
            return;
          }
          await comparePages(framework, browser, pages, url);
          if (isFixture) {
            await checkFeatures(framework, browser, url, url);
          }
        }),
        ...(isFixture
          ? frameworks.map((framework) => () => checkSignIn(browser, framework, out))
          : []),
      ],
      AT_ONCE,
    );
  } finally {
    await browser.close();
    await Promise.all([site.close(), runner?.close(), ...servers.map((server) => server.close())]);
  }
  lap('check the pages in Chrome');
  console.log(
    failures.length === 0 ? '\nEvery check passes.' : `\n${failures.length} checks fail.`,
  );
  return failures.length === 0 ? 0 : 1;
}

// The tools of these frameworks send data about their use, and ask about it.
Object.assign(process.env, { ASTRO_TELEMETRY_DISABLED: '1', NG_CLI_ANALYTICS: 'false' });

process.exitCode = await main();
