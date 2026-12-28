/**
 * @fileoverview
 * @summary The versions of a site: the record of each version folder, the list of the root, the order of the versions and the redirects.
 * @description
 * A build makes one version and knows the others from the output folder (A-27). Each version
 * folder describes itself in `data/version.json`, so the list of the site is a function of
 * the folders that are there. Nothing else has to stay in step:
 *
 * ```text
 *   <out>/1.0.0/data/version.json  --+
 *   <out>/canary/data/version.json --+--> readVersions --> generateSite --> versions.json  (HTTP)
 *   the version of this build      --+                                     versions.js    (from disk)
 *                                                                          versions.html  (no script)
 *                                                                          latest/...     (redirects)
 *                                                                          index.html
 * ```
 *
 * | Kind         | Folder          | Example                 | Can be `latest`                   |
 * | ------------ | --------------- | ----------------------- | --------------------------------- |
 * | `release`    | the version     | `1.2.0`                 | yes, the one with the highest version |
 * | `prerelease` | the version     | `2.0.0-beta.1`          | when the site has no release      |
 * | `channel`    | the channel     | `canary` with `2.0.0-canary.7` | when the site has no other version |
 *
 * @example
 * The versions of a folder, and the newest one
 * ```ts
 * latestOf(readVersions('docs-out'))?.folder; // '1.2.0'
 * ```
 * @author MathAid
 */

export {
  compareVersions,
  latestOf,
  movedPages,
  packPages,
  pagePaths,
  redirectHtml,
  versionFolder,
  versionKind,
  versionList,
} from './versions.utils.ts';
export { LATEST, VERSION_KIND } from './versions.const.ts';
export { latestFiles, movedFiles, nearestPage, readVersions } from './versions.ts';
export type {
  IVersionEntry,
  IVersionList,
  IVersionRecord,
  TVersionKind,
  TVersionPages,
} from './versions.types.ts';
