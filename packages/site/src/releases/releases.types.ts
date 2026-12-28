/**
 * @fileoverview
 * @summary The types of the facts of the releases.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { TVersionKind } from '../versions/versions.types.ts';

/**
 * @summary What the npm registry says about a release.
 * @public
 */
export interface INpmState {
  /** The page of the package version. A registry that is not npmjs.org has none. */
  readonly url?: string;
  /** The npm tags of the release, such as `latest` and `next`. */
  readonly tags: readonly string[];
  /** The message of `npm deprecate`, when every package of the release is deprecated. */
  readonly deprecated?: string;
}

/**
 * @summary What GitHub says about a release.
 * @public
 */
export interface IGitHubState {
  /** The page of the release. */
  readonly url: string;
  /** The notes, in Markdown. */
  readonly notes?: string;
}

/**
 * @summary One past release of a project.
 * @public
 */
export interface IRelease {
  /** The version, for example `1.2.0`. A GitHub release with a tag that has no version uses the tag. */
  readonly version: string;
  /** The kind of the release. `channel` is a release whose name is not a version. */
  readonly kind: TVersionKind;
  /** The date of the release, `YYYY-MM-DD`. */
  readonly date?: string;
  /** The state on npm. Missing for a release that npm does not have. */
  readonly npm?: INpmState;
  /** The state on GitHub. Missing for a release that GitHub does not have. */
  readonly github?: IGitHubState;
}
