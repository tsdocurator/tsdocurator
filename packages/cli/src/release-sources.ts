/**
 * @fileoverview
 * @summary The three places outside the config that know the past releases of a project: git, the npm registry and GitHub (P-033).
 * @description
 * ```text
 *   gitTags          the tags of the repository, with their commits and dates
 *   npmVersions      the versions, dates, npm tags, deprecations and commits of the packages
 *   githubReleases   the releases of the repository, with their notes
 * ```
 *
 * `tsdocurator releases` is the only command that uses the network. A registry or GitHub that
 * does not answer is a warning and not an error, so the other places still count.
 *
 * @example
 * The versions of a package
 * ```ts
 * const { versions } = await npmVersions([{ name: '@x/core', registry: NPM_REGISTRY }]);
 * ```
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';

/**
 * @summary The address of the public npm registry.
 * @type {string}
 * @public
 */
export const NPM_REGISTRY = 'https://registry.npmjs.org';

/**
 * @summary The time that a registry or GitHub has for one answer, in milliseconds.
 * @type {number}
 */
const TIMEOUT = 30_000;

/**
 * @summary The number of pages of releases that the function reads from GitHub, with 100 releases on each.
 * @type {number}
 */
const GITHUB_PAGES = 10;

/**
 * @summary A value of a JSON answer whose fields are not known.
 */
type TJson = Readonly<Record<string, unknown>>;

/**
 * @summary The result of a git command.
 * @internal
 */
export interface IGitResult {
  /** `true` when git ended with the code 0. */
  readonly ok: boolean;
  /** The standard output, with no line break at the end. */
  readonly text: string;
  /** The standard error. */
  readonly error: string;
}

/**
 * @summary Runs git in a folder.
 * @param {string} folder The folder.
 * @param {readonly string[]} args The arguments.
 * @returns {IGitResult} The result. A computer with no git gives `ok: false`.
 * @internal
 */
export function git(folder: string, args: readonly string[]): IGitResult {
  const result = spawnSync('git', ['--no-pager', ...args], {
    cwd: folder,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  });
  return {
    ok: result.status === 0,
    text: (result.stdout ?? '').trimEnd(),
    error: (result.stderr ?? result.error?.message ?? '').trim(),
  };
}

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
 * @summary A tag of the repository.
 * @internal
 */
export interface IGitTag {
  /** The name, for example `v1.2.0`. */
  readonly name: string;
  /** The commit. */
  readonly commit: string;
  /** The date of the tag. A tag with no message has the date of its commit. */
  readonly date?: string;
}

/**
 * @summary Lists the tags of a repository.
 * @param {string} root A folder of the repository.
 * @returns {IGitTag[] | undefined} The tags, by name, or `undefined` when the folder is not in a git repository.
 * @internal
 */
export function gitTags(root: string): IGitTag[] | undefined {
  // The second hash is the commit of a tag with a message. It is empty for the other tags.
  const { ok, text } = git(root, [
    'for-each-ref',
    '--format=%(refname:strip=2)%09%(objectname)%09%(*objectname)%09%(creatordate:unix)',
    'refs/tags',
  ]);
  if (!ok) {
    return undefined;
  }
  return text
    .split(/\r?\n/)
    .filter((line) => line !== '')
    .map((line) => {
      const [name = '', object = '', commit = '', seconds = ''] = line.split('\t');
      const date = /^\d+$/.test(seconds) ? dateOf(Number(seconds) * 1000) : undefined;
      return {
        name,
        commit: commit === '' ? object : commit,
        ...(date === undefined ? {} : { date }),
      };
    });
}

/**
 * @summary Finds the commit of a tag, a branch or a hash in the clone.
 * @param {string} root A folder of the repository.
 * @param {string} ref The tag, the branch or the hash.
 * @returns {string | undefined} The full hash, or `undefined` when the clone does not have it.
 * @internal
 */
export function commitOf(root: string, ref: string): string | undefined {
  const { ok, text } = git(root, [
    'rev-parse',
    '--verify',
    '--quiet',
    '--end-of-options',
    `${ref}^{commit}`,
  ]);
  return ok && /^[0-9a-f]{40,64}$/.test(text) ? text : undefined;
}

/**
 * @summary Fetches JSON.
 * @param {string} url The address.
 * @param {Readonly<Record<string, string>>} headers The headers.
 * @returns {Promise<{ readonly status: number, readonly value: unknown, readonly headers: Headers }>} The status, the value and the headers.
 */
async function fetchJson(
  url: string,
  headers: Readonly<Record<string, string>>,
): Promise<{
  /** The status of the answer. */
  readonly status: number;
  /** The value. `undefined` for an answer that is not a success. */
  readonly value: unknown;
  /** The headers of the answer. */
  readonly headers: Headers;
}> {
  const response = await fetch(url, {
    headers: { 'user-agent': 'tsdocurator', ...headers },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!response.ok) {
    // An unread body keeps the connection open.
    await response.body?.cancel();
    return { status: response.status, value: undefined, headers: response.headers };
  }
  return { status: response.status, value: await response.json(), headers: response.headers };
}

/**
 * @summary A package to ask for in a registry.
 * @internal
 */
export interface INpmPackage {
  /** The name. */
  readonly name: string;
  /** The address of the registry. */
  readonly registry: string;
  /** `false` for a package that is never published: no registry gets its name. Default: `true`. */
  readonly isPublic?: boolean;
}

/**
 * @summary A version that the registry has, over every package that has it.
 * @internal
 */
export interface INpmVersion {
  /** The version. */
  readonly version: string;
  /** The date of the first package with this version. */
  readonly date?: string;
  /** The npm tags. */
  readonly tags: readonly string[];
  /** The message, when every package with this version is deprecated. */
  readonly deprecated?: string;
  /** The commit that the publisher named. */
  readonly commit?: string;
  /** The page of the version on npmjs.com. */
  readonly url?: string;
}

/**
 * @summary What a source on the network gave.
 * @internal
 */
export interface INpmResult {
  /** The versions. */
  readonly versions: readonly INpmVersion[];
  /** The problems, for the user. */
  readonly warnings: readonly string[];
  /** `true` when a registry did not answer, so versions can be missing. */
  readonly failed: boolean;
}

/**
 * @summary One version of one package.
 */
interface IPackageVersion extends INpmVersion {
  /** The time of the publication. */
  readonly time: string;
}

/**
 * @summary Returns a value as an object, or an empty one. An answer from the network can have any form.
 * @param {unknown} value The value.
 * @returns {TJson} The object.
 */
function objectOf(value: unknown): TJson {
  return typeof value === 'object' && value !== null ? (value as TJson) : {};
}

/**
 * @summary Reads the versions of a package from the answer of a registry.
 * @param {INpmPackage} npmPackage The package.
 * @param {unknown} answer The answer.
 * @returns {IPackageVersion[]} The versions.
 */
function versionsOf({ name, registry }: INpmPackage, answer: unknown): IPackageVersion[] {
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
function joinVersion(parts: readonly IPackageVersion[]): INpmVersion {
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
 * @summary Asks the registry for the versions of packages.
 *
 * @description
 * The packages of a monorepo that share a version are one release, so the function joins
 * them. A package that the registry does not have is not published yet, and that is not a
 * problem. The request has no token.
 *
 * @param {readonly INpmPackage[]} packages The packages.
 * @returns {Promise<INpmResult>} The versions and the problems.
 *
 * @internal
 */
export async function npmVersions(packages: readonly INpmPackage[]): Promise<INpmResult> {
  const parts = new Map<string, IPackageVersion[]>();
  const warnings: string[] = [];
  const answers = await Promise.all(
    packages.map(async (npmPackage) => {
      if (npmPackage.isPublic === false) {
        return [];
      }
      const url = `${npmPackage.registry.replace(/\/+$/, '')}/${npmPackage.name.replace('/', '%2f')}`;
      try {
        const { status, value } = await fetchJson(url, { accept: 'application/json' });
        if (value === undefined && status !== 404) {
          const needsToken = status === 401 || status === 403;
          warnings.push(
            `${url} answered ${status}.${needsToken ? ` This registry needs a token, which tsdocurator does not send. When the package is on another registry too, name it with "releases.registry" in the config, for example "${NPM_REGISTRY}".` : ''}`,
          );
        }
        return versionsOf(npmPackage, value);
      } catch (error) {
        warnings.push(`${url} did not answer: ${(error as Error).message}`);
        return [];
      }
    }),
  );
  for (const part of answers.flat()) {
    parts.set(part.version, [...(parts.get(part.version) ?? []), part]);
  }
  const more = warnings.length - 1;
  return {
    versions: [...parts.values()].map(joinVersion),
    // One registry that is down gives the same problem for each package.
    warnings:
      more < 0
        ? []
        : [`${warnings[0]}${more === 0 ? '' : ` (${more + 1} packages have this problem.)`}`],
    failed: more >= 0,
  };
}

/**
 * @summary A release of a GitHub repository.
 * @internal
 */
export interface IGitHubRelease {
  /** The tag. */
  readonly tag: string;
  /** The page of the release. */
  readonly url: string;
  /** The date. */
  readonly date?: string;
  /** The notes, in Markdown. */
  readonly notes?: string;
  /** `true` when GitHub marks the release as a prerelease. */
  readonly isPrerelease: boolean;
}

/**
 * @summary The releases of GitHub, or why there are none.
 * @internal
 */
export interface IGitHubResult {
  /** The releases, the newest first. */
  readonly releases: readonly IGitHubRelease[];
  /** The problem, for the user. */
  readonly warning?: string;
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

/**
 * @summary Asks GitHub for the releases of a repository.
 *
 * @description
 * GitHub gives 60 answers in an hour to a computer with no token, and all computers behind
 * one address share them. So the function sends `GITHUB_TOKEN` or `GH_TOKEN` when there is
 * one, and only to GitHub. `GITHUB_API_URL` is the address of a GitHub Enterprise Server, as
 * in GitHub Actions. A draft is never in the result.
 *
 * @param {string} repository The `owner/name` of the repository.
 * @param {NodeJS.ProcessEnv} env The environment, with the token.
 * @returns {Promise<IGitHubResult>} The releases, or the problem.
 *
 * @internal
 */
export async function githubReleases(
  repository: string,
  env: NodeJS.ProcessEnv,
): Promise<IGitHubResult> {
  const api = (env['GITHUB_API_URL'] ?? 'https://api.github.com').replace(/\/+$/, '');
  const token = env['GITHUB_TOKEN'] ?? env['GH_TOKEN'] ?? '';
  const headers = {
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    ...(token === '' ? {} : { authorization: `Bearer ${token}` }),
  };
  const releases: IGitHubRelease[] = [];
  try {
    for (let page = 1; page <= GITHUB_PAGES; page += 1) {
      const answer = await fetchJson(
        `${api}/repos/${repository}/releases?per_page=100&page=${page}`,
        headers,
      );
      if (!Array.isArray(answer.value)) {
        const isLimit =
          answer.status === 429 || answer.headers.get('x-ratelimit-remaining') === '0';
        return {
          releases: [],
          warning: isLimit
            ? 'GitHub answers no more requests from this address for now. Set GITHUB_TOKEN, or try again in an hour.'
            : answer.status === 404
              ? `GitHub has no repository ${repository}, or it is private. For a private one, set GITHUB_TOKEN.`
              : `GitHub answered ${answer.status} for ${repository}.`,
        };
      }
      for (const row of answer.value.map(objectOf)) {
        const { tag_name: tag, html_url: url, published_at: time, body, draft, prerelease } = row;
        if (typeof tag !== 'string' || typeof url !== 'string' || draft === true) {
          continue;
        }
        const date = typeof time === 'string' ? dateOf(time) : undefined;
        releases.push({
          tag,
          url,
          isPrerelease: prerelease === true,
          ...(date === undefined ? {} : { date }),
          ...(typeof body === 'string' && body.trim() !== '' ? { notes: body } : {}),
        });
      }
      if (answer.value.length < 100) {
        break;
      }
    }
    return { releases };
  } catch (error) {
    return { releases: [], warning: `GitHub did not answer: ${(error as Error).message}` };
  }
}
