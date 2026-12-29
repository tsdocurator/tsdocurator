/**
 * @fileoverview
 * @summary Writes the notes of a GitHub release: your text, the packages, and the commits since the release before.
 * @description
 * Your text is the message of an annotated tag:
 *
 * ```bash
 * git tag -a v0.2.0 -m "Private code has pages of its own."
 * node scripts/release-notes.ts v0.2.0
 * ```
 *
 * A tag with no message is fine. The notes then start with the packages.
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

import { docsAddress } from './docs-address.ts';
import { releasePackages, ROOT } from './workspace-packages.ts';

/** The repository. */
const REPOSITORY = 'https://github.com/tsdocurator/tsdocurator';

/** The registries: their names, and the address of a package in each one. */
const REGISTRIES = Object.freeze({
  github: {
    label: 'GitHub Packages',
    address: (name: string): string =>
      `${REPOSITORY}/pkgs/npm/${name.slice(name.indexOf('/') + 1)}`,
  },
  npm: {
    label: 'npm',
    address: (name: string, version: string): string =>
      `https://www.npmjs.com/package/${name}/v/${version}`,
  },
  jsr: {
    label: 'JSR',
    address: (name: string, version: string): string => `https://jsr.io/${name}@${version}`,
  },
});

/**
 * @summary The short name of a registry, as in `--registry` of `publish.ts`.
 */
export type TRegistryName = keyof typeof REGISTRIES;

/** The most commits in the notes. */
const COMMIT_LIMIT = 100;

/**
 * @summary A commit in the notes.
 */
export interface IReleaseCommit {
  /** The short hash. */
  readonly hash: string;
  /** The first line of its message. */
  readonly title: string;
}

/**
 * @summary What the notes say.
 */
export interface IReleaseFacts {
  /** The tag, such as `v0.1.0`. */
  readonly tag: string;
  /** The message of the tag. Empty for a tag with no message. */
  readonly message: string;
  /** The names of the packages. */
  readonly packages: readonly string[];
  /** The registries that have the packages. */
  readonly registries: readonly TRegistryName[];
  /** The tag of the release before this one. Missing for the first release. */
  readonly before?: string;
  /** The commits since that release, the newest first. */
  readonly commits: readonly IReleaseCommit[];
  /** The address of the docs, when the release publishes them. */
  readonly docs?: string;
}

/**
 * @summary Makes the title of a commit safe for a page of GitHub.
 *
 * @description
 * GitHub sends a message to each account with an `@` before its name. A title such as "Read the tag
 * @param" must call nobody, so an empty comment goes after the `@`. Text in backticks stays as it is:
 * GitHub calls nobody there, and shows each character.
 *
 * @param {string} title The title.
 * @returns {string} The title with no HTML and no mention.
 */
export function safeTitle(title: string): string {
  return title
    .split(/(`[^`]*`)/)
    .map((part, index) =>
      index % 2 === 1 ? part : part.replaceAll('<', '&lt;').replace(/@(?=\w)/g, '@<!-- -->'),
    )
    .join('');
}

/**
 * @summary Writes the notes.
 * @param {IReleaseFacts} facts What the notes say.
 * @returns {string} The notes in Markdown.
 */
export function releaseNotes(facts: IReleaseFacts): string {
  const { tag, message, packages, registries, before, commits, docs } = facts;
  const version = tag.replace(/^v/, '');
  const list = packages.map((name) => {
    const links = registries.map(
      (registry) =>
        `[${REGISTRIES[registry].label}](${REGISTRIES[registry].address(name, version)})`,
    );
    return `- \`${name}\`: ${links.join(', ')}`;
  });
  const changes =
    before === undefined
      ? ['This is the first release.']
      : [
          ...commits
            .slice(0, COMMIT_LIMIT)
            .map(({ hash, title }) => `- ${hash} ${safeTitle(title)}`),
          '',
          `[All changes since ${before}](${REPOSITORY}/compare/${encodeURIComponent(before)}...${encodeURIComponent(tag)})`,
        ];
  return [
    ...(message === '' ? [] : [message, '']),
    ...(docs === undefined ? [] : [`[The docs of ${version}](${docs})`, '']),
    `## Packages, ${version}`,
    '',
    ...list,
    '',
    '## Changes',
    '',
    ...changes,
    '',
  ].join('\n');
}

/**
 * @summary Asks Git.
 * @param {readonly string[]} args The arguments.
 * @returns {string | undefined} The answer, or `undefined` when Git reports an error.
 */
function git(args: readonly string[]): string | undefined {
  const { stdout, status } = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  return status === 0 ? stdout.trim() : undefined;
}

/**
 * @summary Reads what the notes say from Git and from the packages.
 * @param {string} tag The tag.
 * @param {string | undefined} site The address of the website, when the release publishes the docs.
 * @param {string} published The short names of the registries that have the release, with spaces between them.
 * @returns {IReleaseFacts} The facts.
 * @throws {Error} When Git does not have the tag.
 */
function factsOf(tag: string, site: string | undefined, published: string): IReleaseFacts {
  const kind = git(['cat-file', '-t', `refs/tags/${tag}`]);
  if (kind === undefined) {
    throw new Error(`Git has no tag ${tag}.`);
  }
  // A tag with no message of its own gives the message of its commit, which is in the list already.
  const message = kind === 'tag' ? git(['tag', '-l', '--format=%(contents)', tag]) : '';
  const before = git(['describe', '--tags', '--abbrev=0', '--match', 'v*', `${tag}^`]);
  const log =
    before === undefined ? '' : git(['log', '--format=%h %s', `refs/tags/${before}..${tag}`]);
  const commits = (log ?? '')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => ({
      hash: line.slice(0, line.indexOf(' ')),
      title: line.slice(line.indexOf(' ') + 1),
    }));
  return {
    tag,
    message: message ?? '',
    packages: releasePackages().map(({ manifest }) => manifest.name),
    registries: (Object.keys(REGISTRIES) as TRegistryName[]).filter((name) =>
      published.split(' ').includes(name),
    ),
    commits,
    ...(before === undefined ? {} : { before }),
    ...(site === undefined
      ? {}
      : { docs: new URL(`/${tag.replace(/^v/, '')}/en/index.html`, site).href }),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [tag = ''] = process.argv.slice(2);
  process.stdout.write(
    releaseNotes(factsOf(tag, docsAddress(process.env), process.env['REGISTRIES'] ?? 'github')),
  );
}
