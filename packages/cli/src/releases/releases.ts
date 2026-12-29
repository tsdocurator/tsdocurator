/**
 * @fileoverview
 * @summary Finds the past releases of a project, and chooses the ones whose docs a site needs (P-033).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { sortReleases, VERSION_KIND, versionKind } from '@tsdocurator/site';
import { environment, git } from '../cli.io.ts';
import type { IReleasesConfig } from '../config/config.types.ts';
import { commitOf, githubReleases, gitTags, npmVersions } from '../release-sources/index.ts';
import type { IGitTag } from '../release-sources/release-sources.types.ts';
import { GROUP_SIZE, NO_GITHUB } from './releases.const.ts';
import type {
  IFindReleasesOptions,
  IFoundRelease,
  IReleaseSearch,
  IReleaseStatus,
  TDraft,
  TReleaseSource,
} from './releases.types.ts';
import { finish, inRange, tagReader } from './releases.utils.ts';

/**
 * @summary Finds the past releases of a project in the config, the git tags, the npm registry and the GitHub releases.
 *
 * @description
 * The function reads the config and git in the folder, and asks npm and GitHub over the
 * network. A source that fails gives a warning, and the others still count. The folder does
 * not change.
 *
 * Two tags for one version give one release. The tag of the first pattern wins. For the same
 * pattern, the first name in A-Z order wins.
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
  const { packages = [], config = {}, github, env = environment() } = options;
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
    if (release.isPrerelease && versionKind(draft.version) === VERSION_KIND.RELEASE) {
      draft.kind = VERSION_KIND.PRERELEASE;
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
    if (kind === VERSION_KIND.CHANNEL) {
      return 'its name is not a version';
    }
    if (kind === VERSION_KIND.PRERELEASE && config.prereleases !== true) {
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
