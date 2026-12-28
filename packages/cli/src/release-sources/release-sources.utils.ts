/**
 * @fileoverview
 * @summary The helpers of the sources of the releases.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { NPM_REGISTRY } from './release-sources.const.ts';
import type { INpmPackage, INpmVersion, IPackageVersion, TJson } from './release-sources.types.ts';

/**
 * @summary Writes a time as a date.
 * @param {string | number} time A date text, or milliseconds.
 * @returns {string | undefined} The date, `YYYY-MM-DD` in UTC, or `undefined` for a text that is not a date.
 * @internal
 */
export function dateOf(time: string | number): string | undefined {
  const date = new Date(time);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString().slice(0, 10);
}

/**
 * @summary Returns a value as an object, or an empty one. An answer from the network can have any form.
 * @param {unknown} value The value.
 * @returns {TJson} The object.
 */
export function objectOf(value: unknown): TJson {
  return typeof value === 'object' && value !== null ? (value as TJson) : {};
}

/**
 * @summary Reads the versions of a package from the answer of a registry.
 * @param {INpmPackage} npmPackage The package.
 * @param {unknown} answer The answer.
 * @returns {IPackageVersion[]} The versions.
 */
export function versionsOf({ name, registry }: INpmPackage, answer: unknown): IPackageVersion[] {
  const { versions, time, 'dist-tags': tags } = objectOf(answer);
  const times = objectOf(time);
  const isPublic = new URL(registry).hostname === new URL(NPM_REGISTRY).hostname;
  return Object.entries(objectOf(versions)).map(([version, manifest]) => {
    const { gitHead, deprecated } = objectOf(manifest);
    const at = times[version];
    return {
      version,
      time: typeof at === 'string' ? at : '',
      tags: Object.entries(objectOf(tags))
        .filter(([, target]) => target === version)
        .map(([tag]) => tag),
      // An empty message takes a deprecation back.
      ...(typeof deprecated === 'string' && deprecated !== '' ? { deprecated } : {}),
      ...(typeof gitHead === 'string' && /^[0-9a-f]{40,64}$/.test(gitHead)
        ? { commit: gitHead }
        : {}),
      ...(isPublic
        ? { url: `https://www.npmjs.com/package/${name}/v/${encodeURIComponent(version)}` }
        : {}),
    };
  });
}

/**
 * @summary Joins what the packages say about one version.
 * @param {readonly IPackageVersion[]} parts The version in each package that has it.
 * @returns {INpmVersion} The version.
 */
export function joinVersion(parts: readonly IPackageVersion[]): INpmVersion {
  const { version, url } = parts[0] as IPackageVersion;
  const first = parts.map(({ time }) => time).sort()[0] ?? '';
  const date = first === '' ? undefined : dateOf(first);
  const messages = parts.flatMap(({ deprecated }) => deprecated ?? []);
  const commit = parts.find((part) => part.commit !== undefined)?.commit;
  return {
    version,
    tags: [...new Set(parts.flatMap(({ tags }) => tags))].sort(),
    ...(date === undefined ? {} : { date }),
    // One package that is gone, such as a renamed one, does not make the release deprecated.
    ...(messages.length === parts.length ? { deprecated: [...new Set(messages)].join(' ') } : {}),
    ...(commit === undefined ? {} : { commit }),
    ...(url === undefined ? {} : { url }),
  };
}

/**
 * @summary Finds the `owner/name` of a GitHub repository in an address.
 *
 * @example
 * Example 1: The remote of a clone
 * ```ts
 * githubName('git@github.com:x/lib.git'); // 'x/lib'
 * ```
 *
 * @example
 * Example 2: The `repository` of a package.json
 * ```ts
 * githubName('github:x/lib'); // 'x/lib'
 * githubName('https://gitlab.com/x/lib'); // undefined
 * ```
 *
 * @param {string} address The address.
 * @returns {string | undefined} The name, or `undefined` for another host.
 *
 * @internal
 */
export function githubName(address: string): string | undefined {
  const match =
    /^(?:github:)?([\w.-]+\/[\w.-]+)$/.exec(address) ??
    /^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?(?:www\.)?github\.com[/:]([\w.-]+\/[\w.-]+?)\/?(?:#.*)?$/i.exec(
      address,
    );
  return match?.[1]?.replace(/\.git$/, '');
}
