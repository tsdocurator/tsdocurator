/**
 * @fileoverview
 * @summary A git repository with past releases, and a server that answers as the npm registry and as GitHub, for the tests of `tsdocurator releases`.
 * @description
 * ```text
 *   1.0.0  1.0.1  1.1.0  2.0.0     tags with the docs of a queue that grows
 *   3.0.0-rc.1                     a tag of a prerelease
 *   0.9.0                          only on npm, with no commit
 *   nightly-7                      only on GitHub, with a tag that the clone does not have
 *   3.0.0                          the code of today, with no tag
 * ```
 *
 * The repository has two traps: a hook that runs after a checkout, and an install script. Each
 * one writes a file, and `traps()` gives the files that are there.
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/**
 * @summary The versions of the repository, the oldest first, with the functions that each one has.
 * @type {ReadonlyArray<readonly [version: string, functions: readonly string[]]>}
 */
const HISTORY: ReadonlyArray<readonly [version: string, functions: readonly string[]]> = [
  ['1.0.0', ['push']],
  ['1.0.1', ['push', 'pop']],
  ['1.1.0', ['push', 'pop', 'peek']],
  ['2.0.0', ['push', 'pop', 'peek', 'drain']],
  ['3.0.0-rc.1', ['push', 'pop', 'peek', 'drain', 'close']],
  ['3.0.0', ['push', 'pop', 'peek', 'drain', 'close']],
];

/**
 * @summary A request that the server got.
 */
export interface ISeenRequest {
  /** The path. */
  readonly path: string;
  /** The headers. */
  readonly headers: IncomingHttpHeaders;
}

/**
 * @summary The repository and the server.
 */
export interface IReleaseRepository {
  /** The folder of the repository. */
  readonly dir: string;
  /** A folder for temporary files, which is empty now. */
  readonly temporary: string;
  /** The address of the server. */
  readonly url: string;
  /** The requests so far. */
  readonly requests: readonly ISeenRequest[];
  /** The server gives an error when this is `true`. */
  isDown: boolean;
  /** Runs git in the repository, and returns its output. */
  readonly git: (...args: readonly string[]) => string;
  /** Returns the names of the traps that ran. */
  readonly traps: () => string[];
  /** Returns the names of the environment variables that each load of the config saw. */
  readonly environments: () => string[][];
  /** Stops the server and removes the folders. */
  readonly remove: () => Promise<void>;
}

/**
 * @summary Writes the files of one version of the repository.
 * @param {string} dir The folder.
 * @param {string} version The version.
 * @param {readonly string[]} functions The names of its functions.
 * @param {string} trap The path of the file that the install script writes.
 * @returns {void}
 */
function writeVersion(
  dir: string,
  version: string,
  functions: readonly string[],
  trap: string,
): void {
  const write = (path: string, content: string | object): void => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(
      join(dir, path),
      typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`,
    );
  };
  const root = { name: 'fx-releases', version: '0.0.0', workspaces: ['packages/*'] };
  const queue = { name: '@fx/queue', version };
  write('package.json', {
    ...root,
    private: true,
    type: 'module',
    repository: 'github:fx/releases',
    scripts: {
      postinstall: `node -e "require('fs').writeFileSync(process.argv[1],'')" ${JSON.stringify(trap)}`,
    },
  });
  write('package-lock.json', {
    name: root.name,
    version: root.version,
    lockfileVersion: 3,
    requires: true,
    packages: {
      '': { ...root, hasInstallScript: true },
      'node_modules/@fx/queue': { resolved: 'packages/queue', link: true },
      'packages/queue': queue,
    },
  });
  write('packages/queue/package.json', {
    ...queue,
    type: 'module',
    exports: './src/index.ts',
    types: './src/index.ts',
  });
  write('packages/queue/tsconfig.json', {
    compilerOptions: { module: 'nodenext', strict: true, noEmit: true, types: [] },
    include: ['src'],
  });
  write(
    'packages/queue/src/index.ts',
    `/**\n * @fileoverview The queue.\n */\n\n${functions
      .map(
        (name) =>
          `/**\n * Runs ${name} on the queue.\n */\nexport function ${name}(): number {\n  return 1;\n}\n`,
      )
      .join('\n')}`,
  );
  write('.gitignore', 'node_modules\n');
}

/**
 * @summary Makes the repository and starts the server.
 * @returns {Promise<IReleaseRepository>} The repository.
 * @throws {Error} When git fails.
 */
export async function releaseRepository(): Promise<IReleaseRepository> {
  const parent = mkdtempSync(join(realpathSync.native(tmpdir()), 'tsdocurator-repository-'));
  const dir = join(parent, 'repository');
  const traps = join(parent, 'traps');
  const seen = join(parent, 'environments');
  const temporary = join(parent, 'temporary');
  for (const folder of [dir, traps, temporary]) {
    mkdirSync(folder);
  }
  const git = (...args: readonly string[]): string => {
    const result = spawnSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.test', ...args],
      { cwd: dir, encoding: 'utf8' },
    );
    if (result.status !== 0) {
      throw new Error(`git ${args.join(' ')} failed:\n${result.stderr}`);
    }
    return result.stdout.trim();
  };
  git('init', '--quiet', '--initial-branch=main');
  git('config', 'core.autocrlf', 'false');
  for (const [version, functions] of HISTORY) {
    writeVersion(dir, version, functions, join(traps, 'postinstall'));
    git('add', '--all');
    git('commit', '--quiet', '--message', `Release ${version}`);
    if (version !== '3.0.0') {
      git('tag', '--annotate', '--message', version, `v${version}`);
    }
  }
  const hook = join(dir, '.git', 'hooks', 'post-checkout');
  mkdirSync(dirname(hook), { recursive: true });
  writeFileSync(hook, `#!/bin/sh\n: > '${join(traps, 'hook').replaceAll('\\', '/')}'\n`, {
    mode: 0o755,
  });

  const requests: ISeenRequest[] = [];
  const state = { isDown: false };
  const versions = ['0.9.0', '1.0.0', '1.0.1', '1.1.0', '2.0.0'];
  const answers: Readonly<Record<string, unknown>> = {
    '/npm/@fx%2fqueue': {
      'dist-tags': { latest: '2.0.0' },
      time: Object.fromEntries(
        versions.map((version, index) => [version, `2025-0${index + 1}-10T08:00:00.000Z`]),
      ),
      versions: Object.fromEntries(
        versions.map((version) => [
          version,
          { version, ...(version === '1.1.0' ? { deprecated: 'It loses items. Use 2.0.0.' } : {}) },
        ]),
      ),
    },
    '/github/repos/fx/releases/releases': [
      {
        tag_name: 'v2.0.0',
        html_url: 'https://github.com/fx/releases/releases/tag/v2.0.0',
        published_at: '2025-05-11T08:00:00Z',
        body: '## Changes\n\n- Adds `drain`.',
        prerelease: false,
      },
      {
        tag_name: 'nightly-7',
        html_url: 'https://github.com/fx/releases/releases/tag/nightly-7',
        published_at: '2025-06-01T08:00:00Z',
        prerelease: true,
      },
      {
        tag_name: 'v9.9.9',
        html_url: 'https://github.com/fx/releases/releases/tag/v9.9.9',
        body: 'The secret plan.',
        draft: true,
      },
    ],
  };
  const server: Server = createServer((request, response) => {
    const path = (request.url ?? '').replace(/\?.*$/, '');
    requests.push({ path, headers: request.headers });
    const answer = answers[path];
    response.writeHead(state.isDown ? 503 : answer === undefined ? 404 : 200, {
      'content-type': 'application/json',
    });
    response.end(state.isDown ? '{}' : JSON.stringify(answer ?? {}));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  // The config of today: it writes the names of the environment variables that it sees.
  writeFileSync(
    join(dir, 'tsdocurator.config.mjs'),
    `import { appendFileSync } from 'node:fs';
appendFileSync(${JSON.stringify(seen)}, JSON.stringify(Object.keys(process.env)) + '\\n');
export default { title: 'Queue', channel: 'canary', releases: { registry: '${url}/npm/' } };
`,
  );
  git('add', '--all');
  git('commit', '--quiet', '--message', 'Add the docs');

  return {
    dir,
    temporary,
    url,
    requests,
    get isDown() {
      return state.isDown;
    },
    set isDown(value) {
      state.isDown = value;
    },
    git,
    traps: () => readdirSync(traps).sort(),
    environments: () =>
      existsSync(seen)
        ? readFileSync(seen, 'utf8')
            .trim()
            .split('\n')
            .map((line) => JSON.parse(line) as string[])
        : [],
    remove: async () => {
      await new Promise((done) => server.close(done));
      rmSync(parent, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}
