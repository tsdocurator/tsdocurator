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

export { findReleases, releaseStatuses } from './releases.ts';
export { keepFacts, tagReader } from './releases.utils.ts';
export type {
  IFindReleasesOptions,
  IFoundRelease,
  IReleaseSearch,
  IReleaseStatus,
  ITagVersion,
  TReleaseSource,
  TReleaseState,
} from './releases.types.ts';
