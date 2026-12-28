/**
 * @fileoverview
 * @summary The root pages of the site: the redirect to the newest release, the list of every version, and the page of the past releases.
 * @description
 * ```text
 *   index.html             the newest release, in the language of the reader
 *   versions.html          every version, in the source language of the newest release
 *   versions.<locale>.html the same list in each language of the site
 *   releases.html          every past release, when the site knows them (see releases.ts)
 *   releases.<locale>.html the same page in each language of the site
 * ```
 *
 * The picker of the header reads `versions.json`. With no script, it is a link to one of these
 * lists. A build writes them again, for every language that any version has, so the link of
 * an old page works too.
 *
 * @example
 * The root pages of a site with one version
 * ```ts
 * rootPages({ list: versionList([record]), assets: record, footer: undefined, fontsHref: () => undefined });
 * ```
 * @author MathAid
 */

export { releasesPath, versionsPath } from './version-pages.utils.ts';
export { rootPages } from './version-pages.ts';
export type { IRootOptions } from './version-pages.types.ts';
