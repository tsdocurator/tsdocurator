/**
 * @fileoverview
 * @summary The helpers of the past releases.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import {
  compareVersions,
  sortReleases,
  versionFolder,
  versionKind,
  type IRelease,
} from '@tsdocurator/site';

import { OPERATORS, TAG_PATTERNS, TAG_VERSION } from './releases.const.ts';
import type { IFoundRelease, IReleaseSearch, ITagVersion, TDraft } from './releases.types.ts';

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
 * @summary Completes a release: its kind, and the reason when it can have no docs.
 * @param {TDraft} draft The release.
 * @returns {IFoundRelease} The release.
 */
export function finish(draft: TDraft): IFoundRelease {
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
 * @summary Tells if a version is in a range such as `>=1.2 <3`.
 * @param {string} range The comparisons. Every one must be true.
 * @param {string} version The version.
 * @returns {boolean} `true` for a version in the range.
 */
export function inRange(range: string, version: string): boolean {
  return [...range.matchAll(/(>=|<=|>|<|=)\s*(\S+)/g)].every(([, operator, limit]) =>
    OPERATORS[operator as string]?.(compareVersions(version, limit as string)),
  );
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
