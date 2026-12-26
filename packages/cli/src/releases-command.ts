/**
 * @fileoverview
 * @summary The command `tsdocurator releases`: lists the past releases of a project, and builds the docs that the site does not have (P-033).
 * @description
 * ```text
 *   tsdocurator releases                     the list. It writes nothing.
 *   tsdocurator releases build               builds the releases that the options choose
 *   tsdocurator releases build 1.0.0 1.1.0   builds these releases, whatever the options say
 * ```
 *
 * With `--app`, the releases go into a framework project in place of a static site.
 *
 * `build` also writes `releases.json`, so the page of the releases shows the dates, the npm
 * tags, the deprecations and the notes (see `releases.ts` of `@tsdocurator/site`).
 *
 * @example
 * Build the docs of the past releases
 * ```ts
 * await run(['releases', 'build', '--root', '/repo', '--out', 'docs-out'], output);
 * ```
 * @author MathAid
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { checkZone } from '@tsdocurator/app';
import {
  readReleases,
  readVersions,
  refreshRoot,
  RELEASES_FILE,
  releasesJson,
  writeSite,
  type IGenerateOptions,
} from '@tsdocurator/site';
import { discoverWorkspace, type IDiscoverOptions } from '@tsdocurator/workspace';

import type { ILoadedConfig } from './config.ts';
import { buildRelease } from './release-build.ts';
import { git, githubName, NPM_REGISTRY, type INpmPackage } from './release-sources.ts';
import {
  findReleases,
  keepFacts,
  releaseStatuses,
  type IReleaseSearch,
  type IReleaseStatus,
} from './releases.ts';
import type { IOutput } from './run.ts';
import { factsFolder, protectedFolder, siteOptions } from './site-options.ts';
import { versionPackages } from './site-version.ts';

/**
 * @summary What the command needs from the command line and the config.
 * @internal
 */
export interface IReleasesCommand {
  /** The root folder of the workspace. */
  readonly root: string;
  /** The config. */
  readonly loaded: ILoadedConfig;
  /** The options of the workspace discovery. */
  readonly discovery: IDiscoverOptions;
  /** The folder of the pages: the output folder of a static site, or the folder of the data in a framework project. */
  readonly out: string;
  /** The framework project that gets the docs. Default: none, and `out` is a static site. */
  readonly app?: string;
  /** Replaces the generated files of the framework project that the user changed. */
  readonly isForced: boolean;
  /** The title of the site. */
  readonly title?: string;
  /** `true` to write the list as JSON. */
  readonly isJson: boolean;
  /** Arguments of `tsdocurator build` that the user gave, such as `--typescript`. */
  readonly args: readonly string[];
  /** The streams. */
  readonly output: IOutput;
}

/**
 * @summary The fields of a `package.json` that name the places of its releases.
 */
interface IReleaseManifest {
  /** The repository: an address, or an object with one. */
  readonly repository?:
    | string
    | {
        /** The address. */
        readonly url?: string;
      };
  /** The options of `npm publish`. */
  readonly publishConfig?: {
    /** The registry of the package. */
    readonly registry?: string;
  };
}

/**
 * @summary Reads a `package.json`.
 * @param {string} folder Its folder.
 * @returns {IReleaseManifest} The fields. Empty when it cannot be read.
 */
function manifestIn(folder: string): IReleaseManifest {
  try {
    return JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as IReleaseManifest;
  } catch {
    return {};
  }
}

/**
 * @summary Finds the packages that give the version of the site, with the registry of each one.
 * @param {IReleasesCommand} command The command.
 * @param {(message: string) => void} warn Gets a message when the packages have more than one version.
 * @returns {INpmPackage[]} The packages.
 * @throws {RangeError} When the workspace does not have the package of the config.
 */
function packagesOf(command: IReleasesCommand, warn: (message: string) => void): INpmPackage[] {
  const { root, loaded, discovery } = command;
  const { projects } = discoverWorkspace(root, discovery);
  const used = projects.filter(({ role }) => role !== 'ignored');
  const packages = versionPackages(
    used.map(({ manifest }) => manifest),
    loaded.config.versionPackage,
  );
  if (new Set(packages.map(({ version }) => version)).size > 1) {
    warn(
      'The packages have more than one version, so npm and the tags of a single package do not count. Name the package that gives the version with "versionPackage" in the config.',
    );
    return [];
  }
  const registry = loaded.config.releases?.registry;
  return used.flatMap(({ dir, manifest }) =>
    manifest.name === undefined || !packages.includes(manifest)
      ? []
      : [
          {
            name: manifest.name,
            registry:
              (registry === false ? undefined : registry) ??
              manifestIn(join(root, dir)).publishConfig?.registry ??
              NPM_REGISTRY,
            isPublic: registry !== false && manifest.private !== true,
          },
        ],
  );
}

/**
 * @summary Finds the GitHub repository of a workspace.
 * @param {IReleasesCommand} command The command.
 * @returns {string | undefined} The `owner/name`, or `undefined` when there is none, or when the config has `false`.
 */
function repositoryOf({ root, loaded }: IReleasesCommand): string | undefined {
  const named = loaded.config.releases?.github;
  if (named !== undefined) {
    return named === false ? undefined : named;
  }
  const { repository } = manifestIn(root);
  const address = typeof repository === 'string' ? repository : repository?.url;
  return githubName(address ?? git(root, ['remote', 'get-url', 'origin']).text);
}

/**
 * @summary The text of each state in the list.
 * @type {Readonly<Record<IReleaseStatus['state'], string>>}
 */
const STATES: Readonly<Record<IReleaseStatus['state'], string>> = {
  /** The site has the docs. */
  built: 'yes',
  /** `releases build` builds them. */
  chosen: 'to build',
  /** The options leave the release out. */
  'left-out': 'no',
  /** The release has no commit. */
  'no-commit': 'no commit',
};

/**
 * @summary Makes the text of the list: one line for each release, and the reasons under them.
 * @param {readonly IReleaseStatus[]} statuses The releases.
 * @returns {string} The text.
 */
function listText(statuses: readonly IReleaseStatus[]): string {
  // Many releases have the same reason, so each reason is there one time, with a number.
  const reasons = [...new Set(statuses.flatMap(({ reason }) => reason ?? []))];
  const rows = statuses.map(({ release, state, reason }) => [
    release.version,
    release.date ?? '-',
    release.commit?.slice(0, 7) ?? '-',
    release.npm === undefined
      ? '-'
      : [...release.npm.tags, ...(release.npm.deprecated === undefined ? [] : ['deprecated'])].join(
          ', ',
        ) || 'yes',
    `${STATES[state]}${reason === undefined ? '' : ` [${reasons.indexOf(reason) + 1}]`}`,
  ]);
  const table = [['VERSION', 'DATE', 'COMMIT', 'NPM', 'DOCS'], ...rows];
  const widths = [0, 1, 2, 3].map((column) =>
    Math.max(...table.map((row) => (row[column] as string).length)),
  );
  return [
    ...table.map((row) =>
      row
        .map((cell, column) => cell.padEnd(widths[column] ?? 0))
        .join('  ')
        .trimEnd(),
    ),
    ...(reasons.length === 0 ? [] : ['']),
    ...reasons.map((reason, index) => `[${index + 1}] ${reason}`),
    '',
  ].join('\n');
}

/**
 * @summary Finds the releases to build.
 * @param {readonly IReleaseStatus[]} statuses The releases.
 * @param {readonly string[]} names The versions that the user named. None: the releases that the options choose.
 * @returns {{ readonly todo: readonly IReleaseStatus[], readonly unknown: readonly string[] }} The releases, and the names with no release.
 */
function releasesToBuild(
  statuses: readonly IReleaseStatus[],
  names: readonly string[],
): {
  /** The releases to build. */
  readonly todo: readonly IReleaseStatus[];
  /** The names that no release has. */
  readonly unknown: readonly string[];
} {
  if (names.length === 0) {
    return { todo: statuses.filter(({ state }) => state === 'chosen'), unknown: [] };
  }
  const find = (name: string): IReleaseStatus | undefined =>
    statuses.find(({ release }) => release.version === name) ??
    statuses.find(({ release }) => `v${release.version}` === name);
  return {
    todo: [...new Set(names.flatMap((name) => find(name) ?? []))].filter(
      ({ state }) => state !== 'built',
    ),
    unknown: names.filter((name) => find(name) === undefined),
  };
}

/**
 * @summary Writes the facts of the releases, for the page of the releases.
 * @param {IReleaseSearch} search The releases.
 * @param {ReadonlySet<string>} built The versions that the site has.
 * @param {string} folder The folder of the facts.
 * @returns {void}
 * @throws {Error} When the folder has files that tsdocurator did not make.
 */
function writeFacts(search: IReleaseSearch, built: ReadonlySet<string>, folder: string): void {
  // The canaries of a project go away after some time, so the page does not name them.
  const releases = keepFacts(readReleases(folder), search).filter(
    ({ kind, version }) => kind !== 'channel' || built.has(version),
  );
  writeSite(new Map([[RELEASES_FILE, releasesJson(releases)]]), folder);
}

/**
 * @summary Runs `tsdocurator releases`.
 *
 * @description
 * With no name, the function writes the list, and returns 0. With `build`, it builds the
 * releases one after the other, the newest first, so a run that is stopped leaves the most
 * useful ones. A release that cannot be built does not stop the others, and the function
 * returns 1.
 *
 * @param {readonly string[]} positionals The arguments after `releases`.
 * @param {IReleasesCommand} command The workspace, the config and the streams.
 * @returns {Promise<number>} The exit code: 0, 1 when a release was not built, or 2 for wrong arguments.
 *
 * @internal
 */
export async function releasesCommand(
  positionals: readonly string[],
  command: IReleasesCommand,
): Promise<number> {
  const { root, loaded, out, app, output } = command;
  const [action, ...names] = positionals;
  const say = (text: string): unknown => output.stderr.write(`${text}\n`);
  const warn = (message: string): unknown => say(`warning: ${message}`);
  if (action !== undefined && action !== 'build') {
    say(
      `Unknown releases command "${action}". Use "tsdocurator releases" or "tsdocurator releases build". The option --root names the workspace.`,
    );
    return 2;
  }
  const config = loaded.config.releases ?? {};
  let packages;
  try {
    packages = packagesOf(command, warn);
  } catch (error) {
    say((error as Error).message);
    return 2;
  }
  const github = repositoryOf(command);
  const search = await findReleases(root, {
    packages,
    config,
    ...(github === undefined ? {} : { github }),
  });
  search.warnings.forEach(warn);
  const built = new Set(readVersions(out).map(({ folder }) => folder));
  const statuses = releaseStatuses(search.releases, config, built);

  if (action === undefined) {
    if (command.isJson) {
      output.stdout.write(
        `${JSON.stringify(
          statuses.map(({ release, state, reason }) => ({
            ...release,
            state,
            ...(reason === undefined ? {} : { reason }),
          })),
          null,
          2,
        )}\n`,
      );
    } else {
      output.stdout.write(
        statuses.length === 0 ? 'No past release was found.\n' : listText(statuses),
      );
    }
    return 0;
  }

  const { todo, unknown } = releasesToBuild(statuses, names);
  if (unknown.length > 0) {
    say(`No release has the version ${unknown.join(', ')}. "tsdocurator releases" lists them.`);
    return 2;
  }
  if (todo.length === 0 && built.size === 0) {
    say('No release to build. "tsdocurator releases" lists the releases, and says why.');
    return 0;
  }
  let options: IGenerateOptions;
  let closed: string | undefined;
  let facts: string;
  try {
    if (app !== undefined && !command.isForced) {
      // Else every release would fail for the same reason, each one after its install.
      checkZone(app);
    }
    closed = protectedFolder(loaded, app ?? out);
    facts = factsFolder(loaded, out, closed);
    options = (await siteOptions(loaded)).options;
    // First, so the build of each release makes the page of the releases too.
    writeFacts(search, new Set([...built, ...todo.map(({ release }) => release.version)]), facts);
  } catch (error) {
    say((error as Error).message);
    return 1;
  }
  const failed = await buildAll(todo, command);
  writeSite(
    refreshRoot({
      ...options,
      ...(app === undefined ? {} : { output: 'records' }),
      ...(command.title === undefined ? {} : { title: command.title }),
      versions: readVersions(out, warn),
      ...(closed === undefined ? {} : { protectedVersions: readVersions(closed, warn) }),
      releases: readReleases(facts, warn),
    }),
    out,
  );
  say(
    todo.length === 0
      ? 'Nothing to build: the site has the docs of every release that the options choose.'
      : `Built ${todo.length - failed} of ${todo.length} releases in ${app ?? out}.`,
  );
  return failed > 0 ? 1 : 0;
}

/**
 * @summary Builds releases, one after the other. Two builds at the same time would write the same list of versions.
 * @param {readonly IReleaseStatus[]} todo The releases.
 * @param {IReleasesCommand} command The command.
 * @returns {Promise<number>} The number of releases that the site did not get.
 */
async function buildAll(
  todo: readonly IReleaseStatus[],
  command: IReleasesCommand,
): Promise<number> {
  const { root, loaded, out, app, title, output } = command;
  const say = (text: string): unknown => output.stderr.write(`${text}\n`);
  const shown = new Set<string>();
  const stopped = new AbortController();
  // Without this, Ctrl+C would leave the temporary worktree of the release.
  const stop = (): void => stopped.abort();
  process.once('SIGINT', stop);
  let failed = 0;
  try {
    for (const { release, reason } of todo) {
      const { version, commit, date } = release;
      if (commit === undefined || stopped.signal.aborted) {
        failed += 1;
        say(`${version}: no docs. ${commit === undefined ? reason : 'It was stopped.'}`);
        continue;
      }
      say(`${version}: building the commit ${commit.slice(0, 7)} ...`);
      const start = Date.now();
      const { problem, lines } = await buildRelease({
        root,
        version,
        commit,
        ...(date === undefined ? {} : { date }),
        target: app === undefined ? ['--out', out] : ['--app', app],
        args: [
          ...(loaded.file === undefined ? [] : ['--config', loaded.file]),
          ...(title === undefined ? [] : ['--title', title]),
          ...(command.isForced ? ['--force'] : []),
          ...command.args,
        ],
        installEnv: loaded.config.releases?.env ?? [],
        signal: stopped.signal,
      });
      // Every build says the same things about the config, so each line is there one time.
      for (const line of lines.filter((each) => !each.startsWith('Wrote ') && !shown.has(each))) {
        shown.add(line);
        say(`  ${line}`);
      }
      if (problem === undefined) {
        say(`${version}: done in ${Math.round((Date.now() - start) / 1000)} s.`);
      } else {
        failed += 1;
        say(`${version}: no docs. ${problem}`);
      }
    }
  } finally {
    process.off('SIGINT', stop);
  }
  return failed;
}
