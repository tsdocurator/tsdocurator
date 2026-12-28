/**
 * @fileoverview
 * @summary The version of a site when neither the command line nor the config names one: the version of its packages (P-033).
 * @description
 * The root `package.json` of a monorepo is private, and its version says nothing about a
 * release. So the packages decide, and the root counts only when no package has a version:
 *
 * ```text
 *   "versionPackage" in the config          the version of that package
 *   published packages with one version     0.1.0-rc.2, 0.1.0-rc.2   -->  0.1.0-rc.2
 *   published packages with more versions   1.2.0, 2.0.0             -->  current, and a warning
 *   only private packages                   the same two rules for them
 *   no package with a version               the version of the root, else current
 * ```
 *
 * A repository with one package at its root is not a special case: the root is that package.
 *
 * @example
 * The version of a site
 * ```ts
 * const { version, warning } = siteVersion(model.projects, { root: '0.0.2' });
 * ```
 * @author MathAid
 */

export { siteVersion, versionPackages } from './site-version.ts';
export type { ISiteVersion, ISiteVersionOptions } from './site-version.types.ts';
