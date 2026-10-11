/**
 * @fileoverview
 * @summary Installs each fixture monorepo in a temporary copy and type-checks its projects.
 * @description
 * The script reads `fixtures/fixtures.json`. For each fixture, it does these steps:
 *
 * ```text
 *   fixtures/<name> --copy--> <tmp>/<name> --install--> --tsc each project--> compare
 *                                               |                                 |
 *                         package manager missing: skip            "clean" | "errors" | "pnp"
 * ```
 *
 * A copy is necessary for two reasons. The install must not write into the repository.
 * Also, npm refuses to run inside this repository, because the root `package.json` names
 * pnpm in `devEngines`.
 *
 * The script exits with code 1 when an install fails or when a project gives another
 * result than `fixtures.json` expects. A skipped fixture is not a failure.
 *
 * @example
 * Check all fixtures
 * ```bash
 * node scripts/check-fixtures.ts
 * ```
 * @example
 * Check two fixtures and keep the copies
 * ```bash
 * FIXTURES=pnpm-workspace,npm-workspaces KEEP_FIXTURES=1 node scripts/check-fixtures.ts
 * ```
 *
 * @see [The fixtures](/fixtures/README.md)
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @summary The package managers that the fixtures use.
 * @description Yarn has two entries because Yarn 1 and Yarn 4 install in different ways.
 */
type Manager = 'pnpm' | 'npm' | 'yarn-classic' | 'yarn-berry' | 'bun';

/**
 * @summary The result that a type check of one project must give.
 * @description
 * `clean`: no errors. `errors`: a deliberate compile error. `pnp`: needs Plug'n'Play
 * resolution, so the script does not check it.
 */
type Expectation = 'clean' | 'errors' | 'pnp';

/**
 * @summary One entry of `fixtures/fixtures.json`.
 * @description The package manager of the fixture and the expected result of each project.
 */
interface IFixture {
  readonly manager: Manager;
  readonly projects: Readonly<Record<string, Expectation>>;
}

/**
 * @summary How to find and run one package manager.
 * @description
 * `command` is the executable. `accepts` tells if the output of `command --version` is a
 * usable version. `install` holds the arguments of the install command.
 */
interface IManagerCommand {
  readonly command: string;
  readonly accepts: (version: string) => boolean;
  readonly install: readonly string[];
}

/**
 * @summary The install command of each package manager.
 * @description
 * The fixtures have no external dependencies, so every install works without the network.
 * Yarn 1 and Yarn 4 share the `yarn` command, so the version tells them apart.
 * @type {Readonly<Record<Manager, IManagerCommand>>}
 */
const MANAGERS: Readonly<Record<Manager, IManagerCommand>> = {
  pnpm: { command: 'pnpm', accepts: () => true, install: ['install', '--offline'] },
  npm: {
    command: 'npm',
    accepts: () => true,
    install: ['install', '--offline', '--no-audit', '--no-fund'],
  },
  'yarn-classic': {
    command: 'yarn',
    accepts: (version) => version.startsWith('1.'),
    install: ['install', '--non-interactive'],
  },
  'yarn-berry': {
    command: 'yarn',
    accepts: (version) => /^[2-9]\./.test(version),
    install: ['install'],
  },
  bun: { command: 'bun', accepts: () => true, install: ['install'] },
};

/**
 * @summary `true` on Windows, where package managers are `.cmd` files that need a shell.
 * @type {boolean}
 */
const WINDOWS = process.platform === 'win32';

/**
 * @summary The root folder of the repository.
 * @type {string}
 */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @summary The `tsc6` executable of the TypeScript 6 package that the repository uses.
 * @description The script uses TypeScript 6 because it is the version with the compiler API.
 * @type {string}
 */
const TSC = join(
  dirname(createRequire(import.meta.url).resolve('typescript/package.json')),
  'bin',
  'tsc6',
);

/**
 * @summary Runs a command and returns its exit code and output.
 * @description
 * A package manager runs in a shell on Windows, so `.cmd` files such as `pnpm.cmd` start.
 * The shell gets one command line, made from the command and its arguments. The arguments
 * are constants of this script, so they need no escape characters. Node itself always
 * runs without a shell, because its path can contain spaces.
 * @param {string} command The executable.
 * @param {readonly string[]} args The arguments.
 * @param {string} cwd The working folder.
 * @param {boolean} [shell=WINDOWS] Run the command in a shell.
 * @returns {{ status: number, output: string }} The exit code (1 when the command did not
 * start) and the standard output and error, joined.
 */
function run(
  command: string,
  args: readonly string[],
  cwd: string,
  shell: boolean = WINDOWS,
): { status: number; output: string } {
  const result = shell
    ? spawnSync([command, ...args].join(' '), { cwd, shell: true, encoding: 'utf8' })
    : spawnSync(command, args, { cwd, encoding: 'utf8' });
  return { status: result.status ?? 1, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

/**
 * @summary Finds the version of a package manager, if it is installed and usable.
 * @param {IManagerCommand} manager The package manager.
 * @param {string} cwd The working folder. Yarn reports the version of the project there.
 * @returns {string | undefined} The version, or `undefined` when the manager is not usable.
 */
function managerVersion(manager: IManagerCommand, cwd: string): string | undefined {
  const { status, output } = run(manager.command, ['--version'], cwd);
  const version = output.trim().split(/\s+/).pop() ?? '';
  return status === 0 && manager.accepts(version) ? version : undefined;
}

const fixtures = JSON.parse(
  readFileSync(join(ROOT, 'fixtures', 'fixtures.json'), 'utf8'),
) as Readonly<Record<string, IFixture>>;
const only = process.env['FIXTURES']?.split(',').map((name) => name.trim());
const keep = process.env['KEEP_FIXTURES'] === '1';
const lines: string[] = [];
let failures = 0;

for (const [name, fixture] of Object.entries(fixtures)) {
  if (only !== undefined && !only.includes(name)) {
    continue;
  }
  const manager = MANAGERS[fixture.manager];
  const copy = join(mkdtempSync(join(tmpdir(), 'altjsdoc-fixture-')), name);
  cpSync(join(ROOT, 'fixtures', name), copy, { recursive: true });
  try {
    const version = managerVersion(manager, copy);
    if (version === undefined) {
      lines.push(`SKIP  ${name}: ${fixture.manager} is not installed.`);
      continue;
    }
    const install = run(manager.command, manager.install, copy);
    if (install.status !== 0) {
      failures += 1;
      lines.push(`FAIL  ${name}: ${fixture.manager} ${version} install failed.\n${install.output}`);
      continue;
    }
    lines.push(`PASS  ${name}: ${fixture.manager} ${version} install`);
    for (const [project, expected] of Object.entries(fixture.projects)) {
      if (expected === 'pnp') {
        lines.push(`SKIP  ${name}/${project}: needs Plug'n'Play resolution.`);
        continue;
      }
      const check = run(process.execPath, [TSC, '-p', project, '--noEmit'], copy, false);
      const actual: Expectation = check.status === 0 ? 'clean' : 'errors';
      if (actual === expected) {
        lines.push(`PASS  ${name}/${project}: ${actual}`);
      } else {
        failures += 1;
        lines.push(
          `FAIL  ${name}/${project}: expected ${expected}, got ${actual}.\n${check.output}`,
        );
      }
    }
  } finally {
    if (keep) {
      lines.push(`      kept the copy in ${copy}`);
    } else {
      rmSync(dirname(copy), { recursive: true, force: true });
    }
  }
}

console.log(lines.join('\n'));
console.log(failures === 0 ? 'Fixtures: no failures.' : `Fixtures: ${failures} failure(s).`);
process.exitCode = failures === 0 ? 0 : 1;
