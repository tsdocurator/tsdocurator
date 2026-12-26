/**
 * @fileoverview
 * @summary The version of a site when neither the command line nor the config names one: the version of its packages (P-033).
 * @description
 * The root `package.json` of a monorepo is private, and its version says nothing about a
 * release. So the packages decide, and the root counts only when no package has a version:
 *
 * ```text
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
 * const { version, warning } = siteVersion(model.projects, '0.0.2');
 * ```
 * @author MathAid
 */

import type { IProjectModel } from '@altjsdoc/core/model';

/**
 * @summary The name of a version when nothing gives one.
 * @type {string}
 */
const CURRENT = 'current';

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
 * @summary Returns the version of a site from the packages that it documents.
 *
 * @example
 * Example 1: Packages that share a version, with a private root
 * ```ts
 * siteVersion([core, state], '0.0.2').version; // '0.1.0-rc.2', the version of both packages
 * ```
 *
 * @example
 * Example 2: Packages with their own versions
 * ```ts
 * siteVersion([ui, server], '0.0.0'); // { version: 'current', warning: 'The packages have ...' }
 * ```
 *
 * @param {readonly IProjectModel[]} projects The projects of the model. Only the documented ones count.
 * @param {string} [root] The version in the root `package.json`.
 * @returns {ISiteVersion} The version, with a warning when the packages have more than one.
 *
 * @internal
 */
export function siteVersion(projects: readonly IProjectModel[], root?: string): ISiteVersion {
  const packages = projects
    .filter(({ status, info }) => status === 'documented' && (info.manifest.version ?? '') !== '')
    .map(({ info }) => info.manifest);
  const published = packages.filter((manifest) => manifest.private !== true);
  const versions = new Set(
    (published.length > 0 ? published : packages).map(({ version }) => version as string),
  );
  const [first] = versions;
  if (first === undefined) {
    return { version: root ?? CURRENT };
  }
  if (versions.size === 1) {
    return { version: first };
  }
  return {
    version: CURRENT,
    warning: `The packages have more than one version (${[...versions].sort().join(', ')}), so the site has the version "${CURRENT}". Name one with --version-name, or with "version" in the config.`,
  };
}
