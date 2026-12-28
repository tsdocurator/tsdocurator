/**
 * @fileoverview
 * @summary The constants of the past releases.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { IReleasesConfig } from '../config/config.types.ts';
import type { IGitHubResult } from '../release-sources/release-sources.types.ts';

/**
 * @summary The forms of a tag when the config has none: `v1.2.0`, `1.2.0` and `@x/core@1.2.0`.
 * @type {readonly string[]}
 */
export const TAG_PATTERNS: readonly string[] = Object.freeze([
  'v{version}',
  '{version}',
  '{name}@{version}',
]);

/**
 * @summary A version in a tag: two numbers or more, and a prerelease or a build.
 * @type {string}
 */
export const TAG_VERSION = String.raw`(\d+(?:\.\d+)+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)`;

/**
 * @summary The answer of GitHub for a project that does not use it.
 * @type {IGitHubResult}
 */
export const NO_GITHUB: IGitHubResult = Object.freeze({ releases: Object.freeze([]) });

/**
 * @summary Compares two versions with the operator of a range.
 * @type {Readonly<Record<string, (order: number) => boolean>>}
 */
export const OPERATORS: Readonly<Record<string, (order: number) => boolean>> = Object.freeze({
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
});

/**
 * @summary The number of numbers of a version that make its group, by the option `newestOf`.
 * @type {Readonly<Record<NonNullable<IReleasesConfig['newestOf']>, number>>}
 */
export const GROUP_SIZE: Readonly<Record<NonNullable<IReleasesConfig['newestOf']>, number>> =
  Object.freeze({
    /** `2.1.3` is in the group `2`. */
    major: 1,
    /** `2.1.3` is in the group `2.1`. */
    minor: 2,
    /** `2.1.3` is in a group of its own. */
    patch: 3,
  });
