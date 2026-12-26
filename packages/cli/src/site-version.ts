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

import type { IPackageManifest, IProjectModel } from '@tsdocurator/core/model';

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
 * @summary The options of {@linkcode siteVersion}.
 * @internal
 */
export interface ISiteVersionOptions {
  /** The version in the root `package.json`. */
  readonly root?: string;
  /** The package that gives the version, from `versionPackage` in the config. */
  readonly package?: string;
}

/**
 * @summary Returns the packages that give the version of a site: the one that the config names, else the published ones, else the private ones.
 *
 * @example
 * Example 1: A private tool does not count
 * ```ts
 * versionPackages([core, state, privateTool]); // [core, state]
 * ```
 *
 * @example
 * Example 2: The package of the config
 * ```ts
 * versionPackages([ui, server], '@x/ui'); // [ui]
 * ```
 *
 * @param {readonly IPackageManifest[]} manifests The packages of the workspace.
 * @param {string} [name] The package of the config.
 * @returns {readonly IPackageManifest[]} The packages. Each one has a version.
 * @throws {RangeError} When the workspace has no package with the name, or the package has no version.
 *
 * @internal
 */
export function versionPackages(
  manifests: readonly IPackageManifest[],
  name?: string,
): readonly IPackageManifest[] {
  const versioned = manifests.filter(({ version }) => (version ?? '') !== '');
  if (name !== undefined) {
    const named = versioned.find((manifest) => manifest.name === name);
    if (named === undefined) {
      throw new RangeError(
        `versionPackage: the workspace has no package "${name}" with a version.`,
      );
    }
    return [named];
  }
  const published = versioned.filter((manifest) => manifest.private !== true);
  return published.length > 0 ? published : versioned;
}

/**
 * @summary Returns the version of a site from the packages that it documents.
 *
 * @example
 * Example 1: Packages that share a version, with a private root
 * ```ts
 * siteVersion([core, state], { root: '0.0.2' }).version; // '0.1.0-rc.2', the version of both packages
 * ```
 *
 * @example
 * Example 2: Packages with their own versions
 * ```ts
 * siteVersion([ui, server]); // { version: 'current', warning: 'The packages have ...' }
 * siteVersion([ui, server], { package: '@x/ui' }); // { version: '2.0.0' }
 * ```
 *
 * @param {readonly IProjectModel[]} projects The projects of the model. Only the documented ones count, except for the package of the config.
 * @param {ISiteVersionOptions} [options] The version of the root, and the package of the config.
 * @returns {ISiteVersion} The version, with a warning when the packages have more than one.
 * @throws {RangeError} When the workspace does not have the package of the config.
 *
 * @internal
 */
export function siteVersion(
  projects: readonly IProjectModel[],
  options: ISiteVersionOptions = {},
): ISiteVersion {
  const packages = versionPackages(
    projects
      .filter(({ status }) => options.package !== undefined || status === 'documented')
      .map(({ info }) => info.manifest),
    options.package,
  );
  const versions = new Set(packages.map(({ version }) => version as string));
  const [first] = versions;
  if (first === undefined) {
    return { version: options.root ?? CURRENT };
  }
  if (versions.size === 1) {
    return { version: first };
  }
  return {
    version: CURRENT,
    warning: `The packages have more than one version (${[...versions].sort().join(', ')}), so the site has the version "${CURRENT}". Name the package that gives the version with "versionPackage" in the config, or give --version-name.`,
  };
}
