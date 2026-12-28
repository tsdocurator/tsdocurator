/**
 * @fileoverview
 * @summary The three places outside the config that know the past releases of a project: git, the npm registry and GitHub (P-033).
 * @description
 * ```text
 *   gitTags          the tags of the repository, with their commits and dates
 *   npmVersions      the versions, dates, npm tags, deprecations and commits of the packages
 *   githubReleases   the releases of the repository, with their notes
 * ```
 *
 * `tsdocurator releases` is the only command that uses the network. A registry or GitHub that
 * does not answer is a warning and not an error, so the other places still count.
 *
 * @example
 * The versions of a package
 * ```ts
 * const { versions } = await npmVersions([{ name: '@x/core', registry: NPM_REGISTRY }]);
 * ```
 * @author MathAid
 */

export {
  commitOf,
  dateOf,
  git,
  githubName,
  githubReleases,
  gitTags,
  NPM_REGISTRY,
  npmVersions,
  type IGitHubRelease,
  type IGitHubResult,
  type IGitResult,
  type IGitTag,
  type INpmPackage,
  type INpmResult,
  type INpmVersion,
} from './release-sources.ts';
