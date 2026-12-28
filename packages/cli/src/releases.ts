/**
 * @fileoverview
 * @summary Finds the past releases of a project, and chooses the ones whose docs a site needs (P-033).
 * @description
 * Four sources know releases. Docs come from source code (A-04), so a release needs a commit.
 * The first source that has one gives it:
 *
 * ```text
 *   source              version  date  commit           notes  npm tags, deprecated
 *   1. config           x        x     x (the ref)
 *   2. git tags         x        x     x
 *   3. npm registry     x        x     some (gitHead)          x
 *   4. GitHub releases  x        x     (through its tag) x
 * ```
 *
 * {@linkcode findReleases} joins the sources by version. {@linkcode releaseStatuses} says for
 * each release whether the site has its docs, will get them, or not, and why.
 *
 * @example
 * The releases that a site needs
 * ```ts
 * const { releases } = await findReleases('/repo', { packages: [{ name: '@x/core', registry }] });
 * releaseStatuses(releases, {}, new Set()).filter((each) => each.state === 'chosen');
 * ```
 * @author MathAid
 */

import {
  compareVersions,
  sortReleases,
  versionFolder,
  versionKind,
  type IRelease,
} from '@tsdocurator/site';

import type { IReleasesConfig } from './config.ts';
import {
  commitOf,
  git,
  githubReleases,
  gitTags,
  npmVersions,
  type IGitHubResult,
  type IGitTag,
  type INpmPackage,
} from './release-sources.ts';

/**
 * @summary A source of releases.
 * @public
 */
export type TReleaseSource = 'config' | 'git' | 'npm' | 'github';

/**
 * @summary A past release, with the place of its code.
 * @public
 */
export interface IFoundRelease extends IRelease {
  /** The sources that know the release. */
  readonly sources: readonly TReleaseSource[];
  /** The commit of the release, when the clone has it. */
  readonly commit?: string;
  /** Why the docs of the release cannot be built. Missing for a release with a commit. */
  readonly problem?: string;
}

/**
 * @summary The options of {@linkcode findReleases}.
 * @public
 */
export interface IFindReleasesOptions {
  /** The packages that give the version of the site, with their registries. None: npm and tags with `{name}` do not count. */
  readonly packages?: readonly INpmPackage[];
  /** The `releases` options of the config. */
  readonly config?: IReleasesConfig;
  /** The `owner/name` of the GitHub repository. Default: GitHub does not count. */
  readonly github?: string;
  /** The environment, for the token of GitHub. Default: `process.env`. */
  readonly env?: NodeJS.ProcessEnv;
}

/**
 * @summary The result of {@linkcode findReleases}.
 * @public
 */
export interface IReleaseSearch {
  /** The releases, the newest first. */
  readonly releases: readonly IFoundRelease[];
  /** The problems of the sources, for the user. */
  readonly warnings: readonly string[];
  /** The sources on the network that did not answer. */
  readonly failed: ReadonlySet<TReleaseSource>;
}

/**
 * @summary The forms of a tag when the config has none: `v1.2.0`, `1.2.0` and `@x/core@1.2.0`.
 * @type {readonly string[]}
 */
const TAG_PATTERNS: readonly string[] = ['v{version}', '{version}', '{name}@{version}'];

/**
 * @summary A version in a tag: two numbers or more, and a prerelease or a build.
 * @type {string}
 */
const TAG_VERSION = String.raw`(\d+(?:\.\d+)+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)`;

/**
 * @summary Makes a function that reads the version from a tag.
 *
 * @example
 * Example 1: The default patterns
 * ```ts
 * tagReader(undefined, ['@x/core'])('@x/core@1.2.0'); // { version: '1.2.0', pattern: 2 }
 * ```
 *
 * @example
 * Example 2: A pattern of the config
 * ```ts
 * tagReader(['release-{version}'], [])('v1.2.0'); // undefined
 * ```
 *
 * @param {readonly string[]} [patterns] The patterns, with `{version}` and `{name}`.
 * @param {readonly string[]} [names] The names of the packages, for `{name}`.
 * @returns {(tag: string) => { version: string, pattern: number } | undefined} The function. It returns the version and the position of the pattern.
 *
 * @internal
 */
export function tagReader(
  patterns: readonly string[] = TAG_PATTERNS,
  names: readonly string[] = [],
): (tag: string) => ITagVersion | undefined {
  const escaped = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|]/g, String.raw`\$&`);
  const expressions = patterns.map((pattern) =>
    pattern.includes('{name}') && names.length === 0
      ? undefined
      : new RegExp(
          `^${pattern
            .split(/(\{version\}|\{name\})/)
            .map((part) =>
              part === '{version}'
                ? TAG_VERSION
                : part === '{name}'
                  ? `(?:${names.map(escaped).join('|')})`
                  : escaped(part),
            )
            .join('')}$`,
        ),
  );
  return (tag) => {
    for (const [pattern, expression] of expressions.entries()) {
      const version = expression?.exec(tag)?.[1];
      if (version !== undefined) {
        return { version, pattern };
      }
    }
    return undefined;
  };
}

/**
 * @summary The version of a tag.
 * @internal
 */
export interface ITagVersion {
  /** The version. */
  readonly version: string;
  /** The position of the pattern that matched. */
  readonly pattern: number;
}

/**
 * @summary The answer of GitHub for a project that does not use it.
 * @type {IGitHubResult}
 */
const NO_GITHUB: IGitHubResult = { releases: [] };

/**
 * @summary A release while the sources add to it.
 */
type TDraft = {
  -readonly [Key in keyof IFoundRelease]?: IFoundRelease[Key] | undefined;
} & {
  /** The version. */
  readonly version: string;
  /** The sources so far. */
  readonly sources: TReleaseSource[];
};

/**
 * @summary Finds the past releases of a project in the config, the git tags, the npm registry and the GitHub releases.
 *
 * @description
 * The function reads the config and git in the folder, and asks npm and GitHub over the
 * network. A source that fails gives a warning, and the others still count. The folder does
 * not change.
 *
 * Two tags for one version give one release: the tag of the first pattern wins, and then the
 * first name in the order of the alphabet.
 *
 * @example
 * Example 1: Git tags only
 * ```ts
 * const { releases } = await findReleases('/repo');
 * ```
 *
 * @example
 * Example 2: With npm and GitHub
 * ```ts
 * await findReleases('/repo', {
 *   packages: [{ name: '@x/core', registry: 'https://registry.npmjs.org' }],
 *   github: 'x/lib',
 * });
 * ```
 *
 * @param {string} root The root folder of the workspace.
 * @param {IFindReleasesOptions} [options] The packages, the config and the repository.
 * @returns {Promise<IReleaseSearch>} The releases and the problems.
 *
 * @public
 */
export async function findReleases(
  root: string,
  options: IFindReleasesOptions = {},
): Promise<IReleaseSearch> {
  const { packages = [], config = {}, github, env = process.env } = options;
  const warnings: string[] = [];
  const failed = new Set<TReleaseSource>();
  const drafts = new Map<string, TDraft>();
  const draftOf = (version: string, source: TReleaseSource): TDraft => {
    const draft = drafts.get(version) ?? { version, sources: [] };
    drafts.set(version, draft);
    if (!draft.sources.includes(source)) {
      draft.sources.push(source);
    }
    return draft;
  };

  const tags = gitTags(root);
  if (tags === undefined) {
    warnings.push('The folder is not in a git repository, so no release has a commit.');
  } else if (git(root, ['rev-parse', '--is-shallow-repository']).text === 'true') {
    // The default of a CI job: one commit, and no tags.
    warnings.push(
      'The clone is shallow, so tags and commits can be missing. Run "git fetch --unshallow --tags", or set "fetch-depth: 0" for actions/checkout.',
    );
  }
  for (const { version, ref, date } of config.list ?? []) {
    const draft = draftOf(version, 'config');
    const commit = commitOf(root, ref);
    if (commit === undefined) {
      draft.problem = `The clone does not have "${ref}" of the config. Run "git fetch --tags", or correct "releases.list".`;
    } else {
      draft.commit = commit;
    }
    if (date !== undefined) {
      draft.date = date;
    }
  }

  const read = tagReader(
    config.tags,
    packages.map(({ name }) => name),
  );
  const matches = (tags ?? [])
    .flatMap((tag) => {
      const match = read(tag.name);
      return match === undefined ? [] : [{ ...match, tag }];
    })
    .sort((a, b) => a.pattern - b.pattern || (a.tag.name < b.tag.name ? -1 : 1));
  for (const { version, tag } of matches) {
    const draft = draftOf(version, 'git');
    draft.commit ??= tag.commit;
    draft.date ??= tag.date;
  }

  const [npm, hub] = await Promise.all([
    npmVersions(packages),
    github === undefined ? NO_GITHUB : githubReleases(github, env),
  ]);
  warnings.push(...npm.warnings);
  if (npm.failed) {
    failed.add('npm');
  }
  for (const { version, date, commit, tags: npmTags, deprecated, url } of npm.versions) {
    const draft = draftOf(version, 'npm');
    draft.date = date ?? draft.date;
    draft.npm = {
      ...(url === undefined ? {} : { url }),
      tags: npmTags,
      ...(deprecated === undefined ? {} : { deprecated }),
    };
    if (draft.commit === undefined && commit !== undefined) {
      const found = commitOf(root, commit);
      if (found === undefined) {
        draft.problem ??= `The clone does not have the commit ${commit.slice(0, 7)} that npm names. Get the full history with "git fetch --unshallow --tags".`;
      } else {
        draft.commit = found;
      }
    }
  }

  if (hub.warning !== undefined) {
    warnings.push(hub.warning);
    failed.add('github');
  }
  const byName = new Map((tags ?? []).map((tag): [string, IGitTag] => [tag.name, tag]));
  for (const release of hub.releases) {
    const draft = draftOf(read(release.tag)?.version ?? release.tag, 'github');
    draft.date ??= release.date;
    draft.github = {
      url: release.url,
      ...(release.notes === undefined ? {} : { notes: release.notes }),
    };
    if (release.isPrerelease && versionKind(draft.version) === 'release') {
      draft.kind = 'prerelease';
    }
    draft.commit ??= byName.get(release.tag)?.commit;
    if (draft.commit === undefined) {
      draft.problem ??= `The clone does not have the tag "${release.tag}". Run "git fetch --tags".`;
    }
  }
  return {
    releases: sortReleases([...drafts.values()].map(finish)),
    warnings,
    failed,
  };
}

/**
 * @summary Completes a release: its kind, and the reason when it can have no docs.
 * @param {TDraft} draft The release.
 * @returns {IFoundRelease} The release.
 */
function finish(draft: TDraft): IFoundRelease {
  const { version, sources, date, npm, github, kind = versionKind(version) } = draft;
  let { commit, problem } = draft;
  try {
    versionFolder(version);
  } catch (error) {
    commit = undefined;
    problem = (error as Error).message;
  }
  return {
    version,
    kind,
    ...(date === undefined ? {} : { date }),
    ...(npm === undefined ? {} : { npm }),
    ...(github === undefined ? {} : { github }),
    sources,
    ...(commit === undefined
      ? {
          problem:
            problem ??
            'No tag has this version, and npm does not name its commit. Add a tag, or name the commit in "releases.list".',
        }
      : { commit }),
  };
}

/**
 * @summary What a site does with a release.
 *
 * - `built`: the site has its docs.
 * - `chosen`: `tsdocurator releases build` builds its docs.
 * - `left-out`: the options leave it out.
 * - `no-commit`: its docs cannot be built.
 * @public
 */
export type TReleaseState = 'built' | 'chosen' | 'left-out' | 'no-commit';

/**
 * @summary A release, with what the site does with it.
 * @public
 */
export interface IReleaseStatus {
  /** The release. */
  readonly release: IFoundRelease;
  /** What the site does with it. */
  readonly state: TReleaseState;
  /** The reason, for `left-out` and `no-commit`. */
  readonly reason?: string;
}

/**
 * @summary Compares two versions with the operator of a range.
 * @type {Readonly<Record<string, (order: number) => boolean>>}
 */
const OPERATORS: Readonly<Record<string, (order: number) => boolean>> = {
  /** Later, or the same. */
  '>=': (order) => order >= 0,
  /** Earlier, or the same. */
  '<=': (order) => order <= 0,
  /** Later. */
  '>': (order) => order > 0,
  /** Earlier. */
  '<': (order) => order < 0,
  /** The same. */
  '=': (order) => order === 0,
};

/**
 * @summary Tells if a version is in a range such as `>=1.2 <3`.
 * @param {string} range The comparisons. Every one must be true.
 * @param {string} version The version.
 * @returns {boolean} `true` for a version in the range.
 */
function inRange(range: string, version: string): boolean {
  return [...range.matchAll(/(>=|<=|>|<|=)\s*(\S+)/g)].every(([, operator, limit]) =>
    OPERATORS[operator as string]?.(compareVersions(version, limit as string)),
  );
}

/**
 * @summary The number of numbers of a version that make its group, by the option `newestOf`.
 * @type {Readonly<Record<NonNullable<IReleasesConfig['newestOf']>, number>>}
 */
const GROUP_SIZE: Readonly<Record<NonNullable<IReleasesConfig['newestOf']>, number>> = {
  /** `2.1.3` is in the group `2`. */
  major: 1,
  /** `2.1.3` is in the group `2.1`. */
  minor: 2,
  /** `2.1.3` is in a group of its own. */
  patch: 3,
};

/**
 * @summary Says for each release whether the site has its docs, gets them, or not, and why.
 *
 * @description
 * With no option, a site gets the newest release of each minor version, and no prerelease
 * (P-033). A release of `releases.list` in the config is always chosen. A release that the
 * site has already keeps its place: it counts as the newest of its group when it is.
 *
 * @example
 * Example 1: The default
 * ```ts
 * releaseStatuses([release('1.2.1'), release('1.2.0')], {}, new Set());
 * // 1.2.1 is chosen, and 1.2.0 is left out, because 1.2.1 is newer
 * ```
 *
 * @example
 * Example 2: Only the versions from 2.0, with the prereleases
 * ```ts
 * releaseStatuses(releases, { range: '>=2.0.0', prereleases: true }, built);
 * ```
 *
 * @param {readonly IFoundRelease[]} releases The releases.
 * @param {IReleasesConfig} config The `releases` options of the config.
 * @param {ReadonlySet<string>} built The versions that the site has.
 * @returns {IReleaseStatus[]} The statuses, the newest release first.
 *
 * @public
 */
export function releaseStatuses(
  releases: readonly IFoundRelease[],
  config: IReleasesConfig,
  built: ReadonlySet<string>,
): IReleaseStatus[] {
  const size = GROUP_SIZE[config.newestOf ?? 'minor'];
  const listed = new Set((config.list ?? []).map(({ version }) => version));
  const newest = new Map<string, string>();
  const reasonOf = ({ version, kind }: IFoundRelease): string | undefined => {
    if (listed.has(version)) {
      return undefined;
    }
    if (kind === 'channel') {
      return 'its name is not a version';
    }
    if (kind === 'prerelease' && config.prereleases !== true) {
      return 'it is a prerelease';
    }
    if (config.exclude?.includes(version) === true) {
      return 'the config excludes it';
    }
    if (config.range !== undefined && !inRange(config.range, version)) {
      return `it is not in the range ${config.range}`;
    }
    const numbers = /\d+(?:\.\d+)*/.exec(version)?.[0].split('.') ?? [];
    const group = [...numbers, '0', '0'].slice(0, size).join('.');
    const newer = newest.get(group);
    if (newer !== undefined) {
      return `${newer} is newer`;
    }
    if (config.limit !== undefined && newest.size >= config.limit) {
      return `the limit is ${config.limit}`;
    }
    newest.set(group, version);
    return undefined;
  };
  return sortReleases(releases).map((release): IReleaseStatus => {
    // A release with no commit has no place in its group: an older one with a commit is better than none.
    if (release.problem !== undefined && !built.has(release.version)) {
      return { release, state: 'no-commit', reason: release.problem };
    }
    const reason = reasonOf(release);
    if (built.has(release.version)) {
      return { release, state: 'built' };
    }
    return reason === undefined
      ? { release, state: 'chosen' }
      : { release, state: 'left-out', reason };
  });
}

/**
 * @summary Keeps what an earlier search found, for the sources that did not answer now.
 *
 * @description
 * A registry that is down for a minute must not remove the notes and the npm tags from a
 * site. So the facts of the source that failed come from the list of the site.
 *
 * @example
 * Example 1: GitHub did not answer
 * ```ts
 * keepFacts(readReleases(out), search).find((release) => release.version === '1.2.0')?.github;
 * ```
 *
 * @example
 * Example 2: Every source answered, so the new list wins
 * ```ts
 * keepFacts(before, { releases, warnings: [], failed: new Set() }); // releases
 * ```
 *
 * @param {readonly IRelease[]} before The releases of the site.
 * @param {IReleaseSearch} search The new search.
 * @returns {IRelease[]} The releases, the newest first.
 *
 * @internal
 */
export function keepFacts(before: readonly IRelease[], search: IReleaseSearch): IRelease[] {
  if (search.failed.size === 0) {
    return [...search.releases];
  }
  const known = new Map(before.map((release) => [release.version, release]));
  const merged = search.releases.map((release): IRelease => {
    const old = known.get(release.version);
    known.delete(release.version);
    return {
      ...release,
      ...(search.failed.has('npm') && release.npm === undefined && old?.npm !== undefined
        ? { npm: old.npm, ...(old.date === undefined ? {} : { date: old.date }) }
        : {}),
      ...(search.failed.has('github') && release.github === undefined && old?.github !== undefined
        ? { github: old.github, kind: old.kind }
        : {}),
    };
  });
  return sortReleases([...merged, ...known.values()]);
}
