/**
 * @fileoverview
 * @summary Tests of the publish script: where the token comes from, what the npmrc has, and which releases it refuses.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import {
  findProblems,
  findTreeProblem,
  findToken,
  npmrcText,
  registryOf,
  tagOf,
  type IProgramAnswer,
  type TRunGh,
} from '../publish.ts';
import type { IManifest, IWorkspacePackage } from '../workspace-packages.ts';

/** GitHub Packages. */
const GITHUB = registryOf('github');

/** npm. */
const NPM = registryOf('npm');

/**
 * @summary Makes a `gh` that is signed in, or not.
 * @param {string} scopes The line with the scopes.
 * @param {number} [status] The exit code of `gh auth status`.
 * @returns {{ gh: TRunGh, calls: string[] }} The program, and the calls that it got.
 */
function fakeGh(
  scopes: string,
  status = 0,
): Readonly<{
  /** The program. */
  gh: TRunGh;
  /** The calls. */
  calls: string[];
}> {
  const calls: string[] = [];
  return {
    calls,
    gh: (args): IProgramAnswer => {
      calls.push(args.join(' '));
      return args[1] === 'token'
        ? { status: 0, stdout: 'token-of-gh\n' }
        : { status, stdout: scopes };
    },
  };
}

/**
 * @summary Makes a package.
 * @param {Partial<IManifest>} [changes] The fields that are not the normal ones.
 * @returns {IWorkspacePackage} The package.
 */
function pack(changes: Partial<IManifest> = {}): IWorkspacePackage {
  return {
    folder: 'core',
    dir: '/repo/packages/core',
    manifest: {
      name: '@tsdocurator/core',
      version: '1.0.0',
      license: 'ISC',
      repository: { url: 'git+https://github.com/tsdocurator/tsdocurator.git' },
      ...changes,
    },
  };
}

describe('findToken', () => {
  it('takes GITHUB_TOKEN of a workflow, and does not ask gh', () => {
    const { gh, calls } = fakeGh('');
    expect(findToken(GITHUB, { GITHUB_TOKEN: 'token-of-actions' }, gh)).toBe('token-of-actions');
    expect(calls).toEqual([]);
  });

  it('takes the token of gh on a computer, when it can write packages', () => {
    const { gh } = fakeGh("  - Token scopes: 'repo', 'write:packages'");
    expect(findToken(GITHUB, { GITHUB_TOKEN: '' }, gh)).toBe('token-of-gh');
  });

  it('says how to correct gh, and does not read a token that cannot write packages', () => {
    const { gh, calls } = fakeGh("  - Token scopes: 'repo', 'read:packages'");
    expect(() => findToken(GITHUB, {}, gh)).toThrow(/gh auth refresh .*write:packages/);
    expect(calls).toHaveLength(1);
    expect(() => findToken(GITHUB, {}, fakeGh('', 1).gh)).toThrow(/gh auth login/);
  });

  it('for npm, takes NPM_TOKEN, or lets pnpm find the login, and never sends a token to another registry', () => {
    const { gh, calls } = fakeGh('');
    expect(findToken(NPM, { NPM_TOKEN: 'token-of-npm' }, gh)).toBe('token-of-npm');
    expect(findToken(NPM, { GITHUB_TOKEN: 'token-of-actions' }, gh)).toBeUndefined();
    expect(findToken(registryOf('jsr'), { NPM_TOKEN: 'token-of-npm' }, gh)).toBeUndefined();
    expect(calls).toEqual([]);
  });
});

describe('npmrcText', () => {
  it('has the name of a variable, and no token', () => {
    expect(npmrcText(GITHUB, true)).toBe(
      '@tsdocurator:registry=https://npm.pkg.github.com/\n//npm.pkg.github.com/:_authToken=${TSDOCURATOR_PUBLISH_TOKEN}\n',
    );
    expect(npmrcText(NPM, false)).toBe('@tsdocurator:registry=https://registry.npmjs.org/\n');
  });
});

describe('registryOf and tagOf', () => {
  it('take only GitHub Packages, npm, JSR and a registry on this computer', () => {
    expect(registryOf('http://127.0.0.1:4873/').kind).toBe('test');
    expect(registryOf('jsr')).toEqual({ kind: 'jsr', url: 'https://jsr.io/' });
    for (const name of [
      undefined,
      'yarn',
      'https://registry.example.com/',
      'http://127.0.0.1.x:1/',
    ]) {
      expect(() => registryOf(name)).toThrow(/--registry github/);
    }
  });

  it('put a prerelease under "next"', () => {
    expect([tagOf('1.0.0'), tagOf('1.0.0-rc.1')]).toEqual(['latest', 'next']);
  });
});

describe('findProblems', () => {
  it('finds nothing in a release that is ready', () => {
    const env = {
      GITHUB_REPOSITORY: 'TSDocurator/tsdocurator',
      GITHUB_REF_TYPE: 'tag',
      GITHUB_REF_NAME: 'v1.0.0',
    };
    expect(findProblems([pack()], GITHUB, env, true)).toEqual([]);
  });

  it.each<[string, IWorkspacePackage[], RegExp]>([
    ['no version', [pack({ version: '0.0.0' })], /The version is 0\.0\.0/],
    [
      'two versions',
      [pack(), pack({ version: '1.1.0' })],
      /more than one version: 1\.0\.0, 1\.1\.0/,
    ],
    ['no license', [pack({ license: 'UNLICENSED' })], /There is no license/],
    [
      'another owner',
      [pack({ repository: { url: 'https://github.com/someone/tsdocurator.git' } })],
      /only from the owner "tsdocurator"/,
    ],
  ])('refuses a release with %s', (_name, packages, message) => {
    const problems = findProblems(packages, GITHUB, {}, true);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(message);
  });

  it('refuses a missing LICENSE file, a fork, and a tag of another version', () => {
    expect(findProblems([pack()], NPM, {}, false)).toEqual(['The root has no LICENSE file.']);
    expect(findProblems([pack()], NPM, { GITHUB_REPOSITORY: 'fork/tsdocurator' }, true)).toEqual([
      expect.stringMatching(/runs in fork\/tsdocurator/),
    ]);
    const env = { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v2.0.0' };
    expect(findProblems([pack()], NPM, env, true)).toEqual([
      expect.stringMatching(/The tag must be v1\.0\.0/),
    ]);
  });
});

describe('findTreeProblem', () => {
  it('lets a release go only from main, or from a tag', () => {
    expect(findTreeProblem('', { GITHUB_REF_NAME: 'main' })).toBeUndefined();
    expect(findTreeProblem('', { GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'rc/main' })).toMatch(
      /"rc\/main".*from "main"/,
    );
    expect(findTreeProblem('', { GITHUB_REF_NAME: '' })).toMatch(/from "main"/);
    expect(
      findTreeProblem('', { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v1.0.0' }),
    ).toBeUndefined();
  });

  it('needs a commit of each change', () => {
    expect(findTreeProblem(' M README.md', { GITHUB_REF_NAME: 'main' })).toMatch(/not committed/);
  });
});
