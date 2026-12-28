/**
 * @fileoverview
 * @summary The types of the past releases.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IRelease } from '@tsdocurator/site';

import type { IReleasesConfig } from '../config/config.types.ts';
import type { INpmPackage } from '../release-sources/release-sources.types.ts';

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
 * @summary A release while the sources add to it.
 */
export type TDraft = {
  -readonly [Key in keyof IFoundRelease]?: IFoundRelease[Key] | undefined;
} & {
  /** The version. */
  readonly version: string;
  /** The sources so far. */
  readonly sources: TReleaseSource[];
};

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
