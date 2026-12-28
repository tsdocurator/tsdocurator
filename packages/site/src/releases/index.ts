/**
 * @fileoverview
 * @summary The past releases of a project, in `releases.json` of the output folder: what npm and GitHub say about each one.
 * @description
 * `tsdocurator releases build` is the only command that uses the network, so it keeps what it
 * found in the site (P-033). Each later build reads the file, and makes the page of the
 * releases again with no network:
 *
 * ```text
 *   tsdocurator releases build --> releases.json --> tsdocurator build --> releases.html
 *                                                                    releases.<locale>.html
 * ```
 *
 * A release in the file can have no docs. The versions of the site are the folders with a
 * record (see `versions.ts`), and nothing else.
 *
 * @example
 * The releases that a site knows
 * ```ts
 * readReleases('docs-out').map((release) => release.version); // ['1.2.0', '1.1.0']
 * ```
 * @author MathAid
 */

export {
  readReleases,
  RELEASES_FILE,
  releasesJson,
  sortReleases,
  type IGitHubState,
  type INpmState,
  type IRelease,
} from './releases.ts';
