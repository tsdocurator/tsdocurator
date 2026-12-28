/**
 * @fileoverview
 * @summary The types of the version of the site.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The version of a site, and what the user has to know about it.
 * @internal
 */
export interface ISiteVersion {
  /** The version. */
  readonly version: string;
  /** Why the packages do not give one version. */
  readonly warning?: string;
}

/**
 * @summary The options of {@linkcode siteVersion}.
 * @internal
 */
export interface ISiteVersionOptions {
  /** The version in the root `package.json`. */
  readonly root?: string;
  /** The package that gives the version, from `versionPackage` in the config. */
  readonly package?: string;
}
