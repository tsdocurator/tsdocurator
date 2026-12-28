/**
 * @fileoverview
 * @summary The three places outside the config that know the past releases of a project: git, the npm registry and GitHub (P-033).
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { SECOND } from '../cli.const.ts';
import { git } from '../cli.io.ts';
import { GITHUB_PAGES, NPM_REGISTRY } from './release-sources.const.ts';
import { fetchJson } from './release-sources.io.ts';
import type {
  IGitHubRelease,
  IGitHubResult,
  IGitTag,
  INpmPackage,
  INpmResult,
  IPackageVersion,
} from './release-sources.types.ts';
import { dateOf, joinVersion, objectOf, versionsOf } from './release-sources.utils.ts';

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
      const date = /^\d+$/.test(seconds) ? dateOf(Number(seconds) * SECOND) : undefined;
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
