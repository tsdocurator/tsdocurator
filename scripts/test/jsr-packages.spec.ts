/**
 * @fileoverview
 * @summary Tests of the form that JSR gets, and of the setup on JSR.
 * @author MathAid
 */

import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  absoluteLinks,
  DATA_FOLDERS,
  EXTRA_ENTRIES,
  HIDDEN_IMPORTS,
  jsrConfig,
  stageForJsr,
  toDenoForm,
  toNpmForm,
  withSelfTypes,
  type IPublishManifest,
} from '../jsr-packages.ts';
import { askForAccess, setupRequests } from '../jsr-setup.ts';
import { releasePackages, ROOT } from '../workspace-packages.ts';

/** The manifests of the real packages, by folder. */
const MANIFESTS = new Map(
  releasePackages().map(({ folder, dir }) => [
    folder,
    JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as IPublishManifest,
  ]),
);

/**
 * @summary Returns the config of a real package.
 * @param {string} folder The folder of the package.
 * @returns {ReturnType<typeof jsrConfig>} The config.
 */
function configOf(folder: string): ReturnType<typeof jsrConfig> {
  return jsrConfig(folder, MANIFESTS.get(folder) as IPublishManifest);
}

describe('jsrConfig', () => {
  it('has the entry points of npm, and no JSON file', () => {
    const { exports } = configOf('core');
    expect(exports['.']).toBe('./dist/index.js');
    expect(exports['./model']).toBe('./dist/model/index.js');
    expect(Object.values(exports).every((path) => path.endsWith('.js'))).toBe(true);
  });

  it('makes an entry point of a command and of the worker, because JSR has no commands', () => {
    expect(configOf('cli').exports['./bin']).toBe('./dist/bin/bin.js');
    expect(configOf('runner').exports['./bin']).toMatch(/^\.\/dist\/.+\.js$/);
    expect(configOf('program').exports['./worker']).toBe('./dist/pool/pool.worker.js');
  });

  it('gets the packages of this repository from JSR, and the others from npm', () => {
    const { imports, version } = configOf('cli');
    expect(imports['@tsdocurator/core']).toBe(`jsr:@tsdocurator/core@^${version}`);
    expect(imports['yaml']).toMatch(/^npm:yaml@\d/);
    expect(imports['yaml/']).toMatch(/^npm:\/yaml@\d.*\/$/);
  });

  it('names a TypeScript with a compiler API, which TypeScript 7 does not have', () => {
    for (const folder of ['core', 'program']) {
      expect(configOf(folder).imports['typescript']).toBe('npm:typescript@^6.0.0');
    }
    expect(configOf('theme').imports).not.toHaveProperty('typescript');
  });

  it('knows each package that the code finds on the disk, and the source of each worker', () => {
    for (const [folder, { modules }] of Object.entries(HIDDEN_IMPORTS)) {
      const { imports } = configOf(folder);
      for (const name of modules) {
        expect(Object.keys(imports).some((key) => name === key || name.startsWith(key))).toBe(true);
      }
    }
    for (const [folder, entries] of Object.entries(EXTRA_ENTRIES)) {
      for (const path of Object.values(entries)) {
        const source = path.replace('./dist/', 'src/').replace(/\.js$/, '.ts');
        expect(existsSync(join(ROOT, 'packages', folder, source))).toBe(true);
      }
    }
  });
});

describe('The files for JSR', () => {
  it('name their declaration file one time, after a "#!" line', () => {
    const line = '/* @ts-self-types="./a.d.ts" */\n';
    expect(withSelfTypes('export {};\n', 'a.d.ts')).toBe(`${line}export {};\n`);
    expect(withSelfTypes('#!/usr/bin/env node\nrun();\n', 'a.d.ts')).toBe(
      `#!/usr/bin/env node\n${line}run();\n`,
    );
    const done = withSelfTypes('export {};\n', 'a.d.ts');
    expect(withSelfTypes(done, 'a.d.ts')).toBe(done);
  });

  it('have full addresses in the README', () => {
    const base = 'https://github.com/tsdocurator/tsdocurator/blob/v1.0.0';
    expect(
      absoluteLinks('[a](getting-started.md) [b](../../docs/CONFIG.md#x)', 'cli', '1.0.0'),
    ).toBe(`[a](${base}/packages/cli/getting-started.md) [b](${base}/docs/CONFIG.md#x)`);
    const same = '[a](https://pnpm.io) [b](#here) [c](mailto:x@example.com)';
    expect(absoluteLinks(same, 'cli', '1.0.0')).toBe(same);
  });
});

describe('toNpmForm', () => {
  let dir = '';

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tsdocurator-jsr-test-'));
    const files: Readonly<Record<string, string>> = {
      'deno.json': JSON.stringify({
        name: '@s/one',
        version: '1.0.0',
        license: 'ISC',
        exports: { '.': './dist/index.js' },
        imports: {
          '@s/two': 'jsr:@s/two@^1.0.0',
          yaml: 'npm:yaml@2.0.0',
          'yaml/': 'npm:/yaml@2.0.0/',
          '@t/types': 'npm:@t/types@3.0.0',
          unseen: 'npm:unseen@1.0.0',
        },
      }),
      'dist/index.js': withSelfTypes(
        "import { a } from '@s/two/model';\nexport { b } from './b.js';\n",
        'index.d.ts',
      ),
      'dist/index.d.ts': "import type { T } from '@t/types';\nexport { b } from './b.js';\n",
      'dist/b.js': "/**\n * import x from 'unseen';\n */\nexport const b = () => import('yaml');\n",
      'dist/alone.js': "import '@s/two';\n",
    };
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    toNpmForm(dir);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('takes the dependencies from the files that an entry point reaches, and not from a comment', () => {
    const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as unknown;
    expect(manifest).toEqual({
      name: '@jsr/s__one',
      version: '1.0.0',
      type: 'module',
      dependencies: { '@jsr/s__two': '^1.0.0', '@t/types': '3.0.0', yaml: '2.0.0' },
      exports: { '.': { types: './dist/index.d.ts', default: './dist/index.js' } },
    });
  });

  it('gives those files the names on npm, and leaves the addresses of Deno in the others', () => {
    expect(readFileSync(join(dir, 'dist/index.js'), 'utf8')).toContain("'@jsr/s__two/model'");
    expect(readFileSync(join(dir, 'dist/alone.js'), 'utf8')).toBe("import 'jsr:@s/two@^1.0.0';\n");
  });
});

describe('The code files that are only data', () => {
  let dir = '';
  const vite = "import { defineConfig } from 'vite';\nexport default defineConfig({});\n";
  const files: Readonly<Record<string, string>> = {
    'README.md': '# App\n',
    'dist/index.js': "import { shared } from '../assets/shared.js';\nexport const a = shared;\n",
    'dist/index.d.ts': 'export declare const a: number;\n',
    'assets/shared.js': 'export const shared = 1;\n',
    'assets/shared.d.ts': 'export declare const shared: number;\n',
    'assets/client.js': "import { Kernel } from '@webkrnl/core';\nKernel;\n",
    'templates/vue/vite.config.ts': vite,
    'templates/vue/index.html': '<p></p>\n',
    'templates/react/App.tsx': 'export const App = () => <p />;\n',
  };
  const read = (path: string): string => readFileSync(join(dir, 'out/app', path), 'utf8');

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tsdocurator-jsr-data-'));
    const manifest = {
      name: '@s/app',
      version: '1.0.0',
      license: 'ISC',
      files: ['dist', 'assets', 'templates'],
      publishConfig: {
        exports: { '.': { types: './dist/index.d.ts', import: './dist/index.js' } },
      },
    };
    const all = { ...files, 'package.json': JSON.stringify(manifest) };
    for (const [path, text] of Object.entries(all)) {
      mkdirSync(dirname(join(dir, 'app', path)), { recursive: true });
      writeFileSync(join(dir, 'app', path), text);
    }
    stageForJsr(join(dir, 'out'), [{ folder: 'app', dir: join(dir, 'app'), manifest }]);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('get a second ending, when no entry point reaches them', () => {
    const names = readdirSync(join(dir, 'out/app'), { recursive: true, encoding: 'utf8' })
      .map((name) => name.replaceAll('\\', '/'))
      .filter((name) => /^(?:assets|templates)\/.*\./.test(name));
    expect(names.sort()).toEqual([
      'assets/client.js.txt',
      'assets/shared.d.ts',
      'assets/shared.js',
      'templates/react/App.tsx.txt',
      'templates/vue/index.html',
      'templates/vue/vite.config.ts.txt',
    ]);
  });

  it('stay the same through Deno and JSR', () => {
    toNpmForm(join(dir, 'out/app'));
    for (const name of ['assets/client.js', 'templates/vue/vite.config.ts']) {
      expect(read(`${name}.txt`)).toBe(files[name]);
    }
    expect(read('assets/shared.js')).toBe(files['assets/shared.js']);
  });

  it('get wrong imports and comments when they keep their names, as 1.0.0 did on JSR', () => {
    writeFileSync(join(dir, 'out/app/templates/vite.config.ts'), vite);
    writeFileSync(join(dir, 'out/app/templates/App.tsx'), files['templates/react/App.tsx'] ?? '');
    toDenoForm(join(dir, 'out/app'));
    expect(read('templates/vite.config.ts')).toContain("from './vite'");
    expect(read('templates/App.tsx')).toMatch(/^\/\*\* @jsxRuntime classic \*\//);
  });

  it('are in folders that the packages publish', () => {
    for (const [folder, folders] of Object.entries(DATA_FOLDERS)) {
      const published = MANIFESTS.get(folder)?.files ?? [];
      for (const path of folders) {
        expect(published).toContain(path.split('/')[0]);
      }
    }
  });
});

describe('setupRequests', () => {
  it('makes the package first, and changes one field at a time', () => {
    const manifest = MANIFESTS.get('core') as IPublishManifest;
    const requests = setupRequests(manifest);
    expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /scopes/tsdocurator/packages',
      ...Array.from({ length: 3 }, () => 'PATCH /scopes/tsdocurator/packages/core'),
    ]);
    expect(requests[0]?.body).toEqual({ package: 'core' });
    expect(requests[2]?.body).toEqual({
      githubRepository: { owner: 'tsdocurator', name: 'tsdocurator' },
    });
  });

  it('says that a package works on Deno only when it reads no file of its own', () => {
    const denoOf = (folder: string): unknown =>
      setupRequests(MANIFESTS.get(folder) as IPublishManifest)[3]?.body;
    expect(denoOf('core')).toEqual({ runtimeCompat: { node: true, bun: true, deno: true } });
    expect(denoOf('program')).toEqual({ runtimeCompat: { node: true, bun: true, deno: null } });
    expect(denoOf('cli')).toEqual({ runtimeCompat: { node: true, bun: true, deno: false } });
  });

  it('works for every package, and refuses a description that is too long', () => {
    for (const manifest of MANIFESTS.values()) {
      expect(setupRequests(manifest)).toHaveLength(4);
    }
    const long = { name: '@s/a', version: '1.0.0', description: 'x'.repeat(251) };
    expect(() => setupRequests(long)).toThrow(/more than 250/);
  });
});

/** An answer of the JSR of the test. */
interface IAnswer {
  /** The status. */
  readonly status: number;
  /** The body. */
  readonly body: unknown;
}

/** What {@linkcode askForAccess} did in a test. */
interface IAsked {
  /** The access, later. */
  readonly access: Promise<string>;
  /** The bodies of the requests. */
  readonly sent: Record<string, string>[];
  /** The lines that the person saw. */
  readonly lines: string[];
}

describe('askForAccess', () => {
  /**
   * @summary Asks a JSR that is not real, and records what the script sends and shows.
   * @param {readonly IAnswer[]} answers The answers after the first one.
   * @param {number} [minutes=10] The minutes until the code ends.
   * @returns {IAsked} The result.
   */
  function ask(answers: readonly IAnswer[], minutes = 10): IAsked {
    const sent: Record<string, string>[] = [];
    const lines: string[] = [];
    const start = {
      status: 200,
      body: {
        verificationUrl: 'https://jsr.io/auth',
        code: 'ABCD-EFGH',
        exchangeToken: 'exchange',
        pollInterval: 2,
        expiresAt: new Date(Date.now() + minutes * 60_000).toISOString(),
      },
    };
    const access = askForAccess({
      fetch: (_url, init) => {
        sent.push(JSON.parse(String(init.body)) as Record<string, string>);
        const { status, body } = [start, ...answers][sent.length - 1] ?? start;
        return Promise.resolve(Response.json(body, { status }));
      },
      wait: () => Promise.resolve(),
      tell: (line) => lines.push(line),
    });
    return { access, sent, lines };
  }
  const pending = { status: 400, body: { code: 'authorizationPending', message: 'Pending.' } };

  it('shows the address, waits for the person, and never shows the access', async () => {
    const { access, sent, lines } = ask([
      pending,
      pending,
      { status: 200, body: { token: 'jsrd_secret' } },
    ]);
    expect(await access).toBe('jsrd_secret');
    expect(sent).toHaveLength(4);
    expect(lines.join('\n')).toContain('https://jsr.io/auth?code=ABCD-EFGH');
    expect(lines.join('\n')).not.toMatch(/jsrd_secret|exchange/);
  });

  it('sends the hash of its secret first, and the secret only at the end', async () => {
    const { access, sent } = ask([{ status: 200, body: { token: 'x' } }]);
    await access;
    const verifier = sent[1]?.['verifier'] ?? '';
    expect(sent[0]).toEqual({
      challenge: createHash('sha256').update(verifier).digest('base64'),
    });
  });

  it('stops when the person says no, or when the time ends', async () => {
    const denied = { code: 'authorizationDenied', message: 'It was denied.' };
    await expect(ask([{ status: 400, body: denied }]).access).rejects.toThrow('It was denied.');
    await expect(ask([], 0).access).rejects.toThrow('Run it again');
  });
});
