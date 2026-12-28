/**
 * @fileoverview
 * @summary Tests of the past releases: the tags, the choice of the releases, the clean environment, and the exit test of M10.2 on a repository with tags, a fake registry and a fake GitHub.
 * @author MathAid
 */

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { versionKind, type IVersionList } from '@tsdocurator/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { run, type IFoundRelease, type IReleasesConfig } from '../src/index.ts';
import { cleanEnvironment, installOf } from '../src/release-build/index.ts';
import { githubName } from '../src/release-sources/index.ts';
import { keepFacts, releaseStatuses, tagReader } from '../src/releases/index.ts';
import { capture, TYPESCRIPT_FROM } from './helpers.ts';
import { releaseRepository, type IReleaseRepository } from './release-repository.ts';
import { textTree } from './versioned-site.ts';

/**
 * @summary Makes a release with a commit.
 * @param {string} version The version.
 * @param {Partial<IFoundRelease>} [more] More fields.
 * @returns {IFoundRelease} The release.
 */
function release(version: string, more: Partial<IFoundRelease> = {}): IFoundRelease {
  return { version, kind: versionKind(version), sources: ['git'], commit: 'a'.repeat(40), ...more };
}

/**
 * @summary Returns the versions that the options choose.
 * @param {readonly string[]} versions The versions.
 * @param {IReleasesConfig} [config] The options.
 * @param {readonly string[]} [built] The versions of the site.
 * @returns {string[]} The chosen versions, the newest first.
 */
function chosen(
  versions: readonly string[],
  config: IReleasesConfig = {},
  built: readonly string[] = [],
): string[] {
  return releaseStatuses(
    versions.map((version) => release(version)),
    config,
    new Set(built),
  )
    .filter(({ state }) => state === 'chosen')
    .map(({ release: each }) => each.version);
}

describe('the tag of a release', () => {
  it('has one of the usual forms', () => {
    const read = tagReader(undefined, ['@x/core', 'x.y']);
    expect(read('v1.2.0')?.version).toBe('1.2.0');
    expect(read('1.2.0-rc.1')?.version).toBe('1.2.0-rc.1');
    expect(read('@x/core@1.2.0')?.version).toBe('1.2.0');
    expect(read('x.y@1.2.0')?.version).toBe('1.2.0');
    for (const tag of ['canary-20261226-132602', 'v1', '@x/other@1.2.0', 'xzy@1.2.0', 'av1.2.0']) {
      expect(read(tag), tag).toBeUndefined();
    }
  });

  it('can have a form of the config', () => {
    const read = tagReader(['release/{version}', '{name}-v{version}'], ['core']);
    expect(read('release/2.0')?.version).toBe('2.0');
    expect(read('core-v2.0.1')).toEqual({ version: '2.0.1', pattern: 1 });
    expect(read('v2.0.0')).toBeUndefined();
    expect(tagReader(['{name}@{version}'])('core@1.0.0')).toBeUndefined();
  });
});

describe('the choice of the releases', () => {
  const versions = ['1.0.0', '1.0.1', '1.1.0', '1.1.1', '2.0.0', '2.1.0-rc.1'];

  it('is the newest release of each minor version, and no prerelease', () => {
    expect(chosen(versions)).toEqual(['2.0.0', '1.1.1', '1.0.1']);
  });

  it('follows the options', () => {
    expect(chosen(versions, { newestOf: 'major' })).toEqual(['2.0.0', '1.1.1']);
    expect(chosen(versions, { newestOf: 'patch' })).toHaveLength(5);
    expect(chosen(versions, { prereleases: true })[0]).toBe('2.1.0-rc.1');
    expect(chosen(versions, { range: '>=1.1 <2' })).toEqual(['1.1.1']);
    expect(chosen(versions, { range: '>1.0.1 <=1.1.0' })).toEqual(['1.1.0']);
    expect(chosen(versions, { limit: 2 })).toEqual(['2.0.0', '1.1.1']);
    expect(chosen(versions, { exclude: ['1.1.1'] })).toEqual(['2.0.0', '1.1.0', '1.0.1']);
  });

  it('always has the releases that the config names', () => {
    const list = [{ version: '2.1.0-rc.1', ref: 'main' }];
    expect(chosen(versions, { list, range: '>=2' })).toEqual(['2.1.0-rc.1', '2.0.0']);
  });

  it('does not have a release again, or one that is older than a release of the site', () => {
    expect(chosen(versions, {}, ['1.1.1', '1.0.0'])).toEqual(['2.0.0', '1.0.1']);
  });

  it('takes an older release when the newest one has no commit, and says why', () => {
    const { commit, ...lost } = release('1.1.1', { problem: 'No tag.' });
    expect(commit).toBeDefined();
    const statuses = releaseStatuses([lost, release('1.1.0'), release('1.0.9')], {}, new Set());
    expect(statuses.map(({ state, reason }) => [state, reason])).toEqual([
      ['no-commit', 'No tag.'],
      ['chosen', undefined],
      ['chosen', undefined],
    ]);
  });

  it('gives a reason for each release that it leaves out', () => {
    const reasons = releaseStatuses(
      [...versions, 'nightly-7'].map((version) => release(version)),
      {},
      new Set(),
    ).flatMap(({ release: each, reason }) =>
      reason === undefined ? [] : [[each.version, reason]],
    );
    expect(reasons).toEqual([
      ['2.1.0-rc.1', 'it is a prerelease'],
      ['1.1.0', '1.1.1 is newer'],
      ['1.0.0', '1.0.1 is newer'],
      ['nightly-7', 'its name is not a version'],
    ]);
  });
});

describe('what the site knew before', () => {
  it('stays when a source does not answer, and only then', () => {
    const github = { url: 'https://github.com/x/lib/releases/1', notes: 'Old.' };
    const before = [release('1.0.0', { github }), release('0.9.0', { npm: { tags: [] } })];
    const releases = [release('1.0.0')];
    const kept = keepFacts(before, { releases, warnings: [], failed: new Set(['github']) });
    expect(kept.map(({ version }) => version)).toEqual(['1.0.0', '0.9.0']);
    expect(kept[0]?.github).toEqual(github);
    expect(keepFacts(before, { releases, warnings: [], failed: new Set() })).toEqual(releases);
  });
});

describe('the name of a GitHub repository', () => {
  it('comes from every form of an address', () => {
    for (const address of [
      'https://github.com/x/lib.git',
      'git+https://github.com/x/lib.git',
      'git@github.com:x/lib.git',
      'ssh://git@github.com/x/lib',
      'github:x/lib',
      'x/lib',
      'https://github.com/x/lib#readme',
    ]) {
      expect(githubName(address), address).toBe('x/lib');
    }
    for (const address of ['https://gitlab.com/x/lib', 'https://notgithub.com/x/lib', '']) {
      expect(githubName(address), address).toBeUndefined();
    }
  });
});

describe('the programs that work on an old release', () => {
  it('get no secret', () => {
    const env = {
      Path: '/bin',
      HOME: '/home/x',
      NPM_TOKEN: 'a',
      GITHUB_TOKEN: 'b',
      npm_config_registry: 'c',
      NODE_OPTIONS: '--require ./x.js',
      HTTPS_PROXY: 'http://user:password@proxy',
    };
    expect(cleanEnvironment(env)).toEqual({ Path: '/bin', HOME: '/home/x' });
    expect(Object.keys(cleanEnvironment(env, { network: true, names: ['NPM_TOKEN'] }))).toEqual([
      'Path',
      'HOME',
      'NPM_TOKEN',
      'HTTPS_PROXY',
    ]);
  });

  it('install from the lockfile, with no scripts', () => {
    const top = mkdtempSync(join(tmpdir(), 'tsdocurator-locks-'));
    const root = join(top, 'app');
    mkdirSync(root);
    try {
      expect(installOf(root, top)).toBeUndefined();
      const files: ReadonlyArray<readonly [file: string, text: string, command: RegExp]> = [
        ['package-lock.json', '{}', /^npm ci .*--ignore-scripts/],
        ['yarn.lock', '# yarn lockfile v1\n', /^yarn install --frozen-lockfile --ignore-scripts/],
        ['yarn.lock', '__metadata:\n  version: 8\n', /^yarn install --immutable --mode=skip-build/],
        ['bun.lock', '{}', /^bun install --frozen-lockfile --ignore-scripts/],
        ['pnpm-lock.yaml', '', /^pnpm install --frozen-lockfile --ignore-scripts/],
      ];
      for (const [file, text, command] of files) {
        writeFileSync(join(top, file), text);
        expect(installOf(root, top)?.command, file).toMatch(command);
        expect(installOf(root, top)?.folder).toBe(top);
      }
    } finally {
      rmSync(top, { recursive: true, force: true });
    }
  });
});

describe('tsdocurator releases', () => {
  let repository: IReleaseRepository;
  let out: string;
  const saved = { ...process.env };
  const cwd = process.cwd();
  const releases = async (
    ...args: readonly string[]
  ): Promise<
    ReturnType<typeof capture> & {
      /** The exit code. */
      readonly code: number;
    }
  > => {
    const output = capture();
    const options = ['--out', out, '--workers', '0'];
    const code = await run(
      ['releases', '--root', repository.dir, ...args, ...options, '--typescript', 'typescript'],
      output,
    );
    return { ...output, code };
  };
  const list = (): IVersionList =>
    JSON.parse(readFileSync(join(out, 'versions.json'), 'utf8')) as IVersionList;

  beforeAll(async () => {
    repository = await releaseRepository();
    out = join(repository.temporary, '..', 'site');
    Object.assign(process.env, {
      TEMP: repository.temporary,
      TMP: repository.temporary,
      TMPDIR: repository.temporary,
      GITHUB_API_URL: `${repository.url}/github`,
      GITHUB_TOKEN: 'a-secret',
      MY_PASSWORD: 'another-secret',
    });
    // The TypeScript of the command line resolves from the current folder.
    process.chdir(TYPESCRIPT_FROM);
  }, 60_000);

  afterAll(async () => {
    process.chdir(cwd);
    for (const name of Object.keys(process.env)) {
      if (!(name in saved)) {
        delete process.env[name];
      }
    }
    Object.assign(process.env, saved);
    await repository.remove();
  });

  it('lists the releases of git, npm and GitHub, and writes nothing', async () => {
    const { code, out: text, err } = await releases();
    expect(code).toBe(0);
    expect(err()).toBe('');
    const rows = text()
      .split('\n')
      .map((line) => line.trim().split(/ {2,}/));
    expect(
      rows.slice(1, 8).map(([version, date, , npm, docs]) => [version, date, npm, docs]),
    ).toEqual([
      ['3.0.0-rc.1', expect.any(String), '-', 'no [1]'],
      ['2.0.0', '2025-05-10', 'latest', 'to build'],
      ['1.1.0', '2025-04-10', 'deprecated', 'to build'],
      ['1.0.1', '2025-03-10', 'yes', 'to build'],
      ['1.0.0', '2025-02-10', 'yes', 'no [2]'],
      ['0.9.0', '2025-01-10', 'yes', 'no commit [3]'],
      ['nightly-7', '2025-06-01', '-', 'no commit [4]'],
    ]);
    expect(text()).toContain('[2] 1.0.1 is newer');
    expect(text()).toMatch(/\[3\] No tag has this version/);
    expect(text()).toMatch(/\[4\] .*git fetch --tags/);
    // A draft is not public.
    expect(text()).not.toContain('9.9.9');
    expect(readdirSync(join(out, '..'))).not.toContain('site');
  });

  it('says that a shallow clone can miss releases', async () => {
    const clone = join(repository.temporary, '..', 'shallow');
    repository.git(
      'clone',
      '--quiet',
      '--depth',
      '1',
      '--no-tags',
      `file://${repository.dir}`,
      clone,
    );
    const { out: text, err } = await releases('--root', clone);
    expect(err()).toContain('fetch-depth: 0');
    expect(text()).toContain('no commit');
    expect(text()).not.toContain('to build');
  });

  it('sends the token to GitHub only', () => {
    const tokens = repository.requests.map(({ path, headers }) => [path, headers.authorization]);
    expect(tokens).toContainEqual(['/npm/@fx%2fqueue', undefined]);
    expect(tokens).toContainEqual(['/github/repos/fx/releases/releases', 'Bearer a-secret']);
  });

  it('writes the list as JSON', async () => {
    const { out: text } = await releases('--format', 'json');
    const rows = JSON.parse(text()) as Array<
      IFoundRelease & {
        /** The state. */
        readonly state: string;
      }
    >;
    expect(rows.find(({ version }) => version === '2.0.0')).toMatchObject({
      state: 'chosen',
      sources: ['git', 'npm', 'github'],
      commit: repository.git('rev-parse', 'v2.0.0^{commit}'),
      github: { notes: expect.stringContaining('drain') as string },
    });
  });

  it('builds the docs of each chosen release from its commit', async () => {
    const before = repository.git('status', '--porcelain', '--ignored');
    const { code, err } = await releases('build');
    expect(err()).toContain('Built 3 of 3 releases');
    expect(code).toBe(0);
    expect(list().versions.map(({ folder, date, kind }) => [folder, date, kind])).toEqual([
      ['2.0.0', '2025-05-10', 'release'],
      ['1.1.0', '2025-04-10', 'release'],
      ['1.0.1', '2025-03-10', 'release'],
    ]);
    expect(list().aliases).toEqual({ latest: '2.0.0' });
    const pages = (version: string): string[] =>
      readdirSync(join(out, version, 'en', 'api', '@fx', 'queue'))
        .filter((file) => /^(?:pop|peek|drain|close)\.html$/.test(file))
        .sort();
    expect(pages('1.0.1')).toEqual(['pop.html']);
    expect(pages('1.1.0')).toEqual(['peek.html', 'pop.html']);
    expect(pages('2.0.0')).toEqual(['drain.html', 'peek.html', 'pop.html']);
    // The repository did not change, and nothing is left of the builds.
    expect(repository.git('status', '--porcelain', '--ignored')).toBe(before);
    expect(repository.git('worktree', 'list', '--porcelain').match(/^worktree /gm)).toHaveLength(1);
    expect(
      readdirSync(repository.temporary).filter((name) => name.startsWith('tsdocurator-release-')),
    ).toEqual([]);
  }, 180_000);

  it('runs no hook and no install script, and gives no secret to the build', () => {
    expect(repository.traps()).toEqual([]);
    const secrets = ['GITHUB_TOKEN', 'MY_PASSWORD'];
    const seen = repository
      .environments()
      .map((names) => secrets.filter((secret) => names.includes(secret)));
    // The first loads are in this process. The last three are the builds of the releases.
    expect(seen[0]).toEqual(secrets);
    expect(seen.slice(-3)).toEqual([[], [], []]);
  });

  it('makes a page of the releases', () => {
    const page = readFileSync(join(out, 'releases.html'), 'utf8');
    expect(page).toContain('Adds <code>drain</code>.');
    expect(page).toContain('It loses items. Use 2.0.0.');
    expect(page).toContain('<bdi>0.9.0</bdi>');
    expect(page).not.toMatch(/nightly-7|secret plan/);
  });

  it('builds nothing the second time', async () => {
    const before = readFileSync(join(out, 'versions.json'), 'utf8');
    const { code, err } = await releases('build');
    expect(code).toBe(0);
    expect(err()).toContain('Nothing to build');
    expect(readFileSync(join(out, 'versions.json'), 'utf8')).toBe(before);
  });

  it('builds a past release into a framework project, and changes only its generated files', async () => {
    const app = join(repository.temporary, '..', 'app');
    const typescript = ['--workers', '0', '--typescript', 'typescript'];
    const create = capture();
    const created = await run(
      [
        ...['create-app', repository.dir, '--framework', 'vanilla', '--app', app],
        ...['--version-name', '3.0.0', '--channel', '', ...typescript],
      ],
      create,
    );
    expect(created, create.err()).toBe(0);
    const inApp = async (...args: readonly string[]): Promise<readonly [number, string]> => {
      const output = capture();
      const code = await run(
        ['releases', ...args, '--root', repository.dir, '--app', app, ...typescript],
        output,
      );
      return [code, output.out() + output.err()];
    };
    const mine = (): Array<[string, string]> =>
      [...textTree(app)].filter(([path]) => !/tsdocurator\/generated|tsdocurator-data/.test(path));
    const before = mine();

    const [code, text] = await inApp('build', '2.0.0');
    expect(code, text).toBe(0);
    expect(text).toContain('Built 1 of 1 releases');
    expect(mine()).toEqual(before);
    const read = (path: string): string => readFileSync(join(app, path), 'utf8');
    const data = 'public/tsdocurator-data';
    expect(read(`${data}/2.0.0/en/api/@fx/queue/drain.html.json`)).toContain('Runs drain');
    expect(read(`${data}/releases.html.json`)).toContain('Adds <code>drain</code>.');
    expect(JSON.parse(read(`${data}/index.html.json`))).toMatchObject({
      redirect: '3.0.0/en/index.html',
    });
    // No page of a static site is in the project.
    expect([...textTree(join(app, data)).keys()].filter((path) => /\.html$/.test(path))).toEqual(
      [],
    );
    expect(read('src/tsdocurator/generated/routes.js')).toMatch(
      /latest = "3\.0\.0"[^]*"folder": "3\.0\.0"[^]*"folder": "2\.0\.0"/,
    );
    const boot = /"latest":"([^"]+)","builds":(\{[^}]*\})/.exec(read(`${data}/boot.js`));
    expect(boot?.[1]).toBe('3.0.0');
    expect(Object.keys(JSON.parse(boot?.[2] ?? '{}') as object).sort()).toEqual(['2.0.0', '3.0.0']);
    expect((await inApp())[1]).toMatch(/^2\.0\.0 .* yes$/m);

    // The command does not start a build that it cannot write.
    writeFileSync(join(app, 'src/tsdocurator/generated/routes.js'), '// mine\n');
    const [refused, reason] = await inApp('build', '1.1.0');
    expect([refused, reason]).toEqual([1, expect.stringContaining('generated/routes.js')]);
    expect(reason).not.toContain('building the commit');
  }, 120_000);

  it('keeps the notes when npm and GitHub do not answer', async () => {
    repository.isDown = true;
    try {
      const { code, err } = await releases('build');
      expect(code).toBe(0);
      expect(err()).toMatch(/warning: .*503/);
      const page = readFileSync(join(out, 'releases.html'), 'utf8');
      expect(page).toContain('Adds <code>drain</code>.');
      expect(page).toContain('It loses items. Use 2.0.0.');
    } finally {
      repository.isDown = false;
    }
  });

  it('refuses a version that no release has, and explains one with no commit', async () => {
    const unknown = await releases('build', '7.0.0');
    expect(unknown.code).toBe(2);
    expect(unknown.err()).toContain('7.0.0');
    const lost = await releases('build', '0.9.0');
    expect(lost.code).toBe(1);
    expect(lost.err()).toMatch(/0\.9\.0: no docs\. No tag has this version/);
    const wrong = await releases('publish');
    expect(wrong.code).toBe(2);
  });

  it('builds a named prerelease, and goes on after a release that fails', async () => {
    // The code of this tag has an error in its lockfile.
    writeFileSync(join(repository.dir, 'package-lock.json'), '{');
    repository.git('commit', '--quiet', '--all', '--message', 'Break the lockfile');
    repository.git('tag', 'v3.1.0');
    const { code, err } = await releases('build', '3.1.0', 'v3.0.0-rc.1');
    expect(code).toBe(1);
    expect(err()).toMatch(/3\.1\.0: no docs\. "npm ci .*" failed:/);
    expect(err()).toContain('Built 1 of 2 releases');
    expect(list().versions[0]).toMatchObject({ folder: '3.0.0-rc.1', kind: 'prerelease' });
    expect(list().aliases).toEqual({ latest: '2.0.0' });
  }, 120_000);
});
