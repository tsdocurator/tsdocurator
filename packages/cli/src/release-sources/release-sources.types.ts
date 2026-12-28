/**
 * @fileoverview
 * @summary The types of the sources of the releases.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary A value of a JSON answer whose fields are not known.
 */
export type TJson = Readonly<Record<string, unknown>>;

/**
 * @summary A tag of the repository.
 * @internal
 */
export interface IGitTag {
  /** The name, for example `v1.2.0`. */
  readonly name: string;
  /** The commit. */
  readonly commit: string;
  /** The date of the tag. A tag with no message has the date of its commit. */
  readonly date?: string;
}

/**
 * @summary A package to ask for in a registry.
 * @internal
 */
export interface INpmPackage {
  /** The name. */
  readonly name: string;
  /** The address of the registry. */
  readonly registry: string;
  /** `false` for a package that is never published: no registry gets its name. Default: `true`. */
  readonly isPublic?: boolean;
}

/**
 * @summary A version that the registry has, over every package that has it.
 * @internal
 */
export interface INpmVersion {
  /** The version. */
  readonly version: string;
  /** The date of the first package with this version. */
  readonly date?: string;
  /** The npm tags. */
  readonly tags: readonly string[];
  /** The message, when every package with this version is deprecated. */
  readonly deprecated?: string;
  /** The commit that the publisher named. */
  readonly commit?: string;
  /** The page of the version on npmjs.com. */
  readonly url?: string;
}

/**
 * @summary What a source on the network gave.
 * @internal
 */
export interface INpmResult {
  /** The versions. */
  readonly versions: readonly INpmVersion[];
  /** The problems, for the user. */
  readonly warnings: readonly string[];
  /** `true` when a registry did not answer, so versions can be missing. */
  readonly failed: boolean;
}

/**
 * @summary One version of one package.
 */
export interface IPackageVersion extends INpmVersion {
  /** The time of the publication. */
  readonly time: string;
}

/**
 * @summary A release of a GitHub repository.
 * @internal
 */
export interface IGitHubRelease {
  /** The tag. */
  readonly tag: string;
  /** The page of the release. */
  readonly url: string;
  /** The date. */
  readonly date?: string;
  /** The notes, in Markdown. */
  readonly notes?: string;
  /** `true` when GitHub marks the release as a prerelease. */
  readonly isPrerelease: boolean;
}

/**
 * @summary The releases of GitHub, or why there are none.
 * @internal
 */
export interface IGitHubResult {
  /** The releases, the newest first. */
  readonly releases: readonly IGitHubRelease[];
  /** The problem, for the user. */
  readonly warning?: string;
}
