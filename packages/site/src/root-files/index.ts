/**
 * @fileoverview
 * @summary The files that all the versions of a site share.
 * @description
 * ```text
 *   <out>/index.html      the newest version, or the list of the versions
 *   <out>/versions.html   every version
 *   <out>/releases.html   the past releases, when the site knows them
 *   <out>/versions.js     the list of the versions, for the pages of each version
 *   <out>/latest/...      redirects to the newest release
 * ```
 *
 * A build writes them after the pages of its version. {@linkcode refreshRoot} makes them again with
 * no other file, for example after a version is gone.
 * @author MathAid
 */

export { refreshRoot, rootFiles } from './root-files.ts';
export { localeFonts, wholeRecords, writerOf } from './root-files.utils.ts';
