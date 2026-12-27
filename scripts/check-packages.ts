/**
 * @fileoverview
 * @summary Checks the packages as a user gets them: it publishes them to a registry on this computer, installs them in an empty project, and uses them.
 * @description
 * A package can work in the repository and fail after an install: a file that is not in `files`, a
 * dependency that is not named, or an address that only the repository has. This script finds that
 * before a release:
 *
 * ```text
 *   scripts/publish.ts --registry http://127.0.0.1:<port>/     the real script, with a token for the test
 *          |
 *          v
 *   a small registry in this process --> pnpm install, in an empty project in a temporary folder
 *                                             |
 *                                             +-- every entry point loads, and its types compile
 *                                             +-- "tsdocurator build" gives the same site as the source
 *                                             +-- the runner and the content server start
 * ```
 *
 * pnpm gives a package only the dependencies that it names, so a missing name is an error.
 *
 * ```bash
 * pnpm check:packages
 * ```
 *
 * `--keep` leaves the project in the temporary folder, to look at a problem. The exit code is 1
 * when a check fails. The packages of other people come from npm, so the
 * script needs the network one time.
 * @author MathAid
 */

import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { releasePackages, ROOT } from './workspace-packages.ts';

/** The checks that failed. */
const failures: string[] = [];

/**
 * @summary Writes the result of one check.
 * @param {string} name The check.
 * @param {boolean} ok `true` when it passes.
 * @param {unknown} [detail] What the script saw.
 * @returns {void}
 */
function record(name: string, ok: boolean, detail: unknown = ''): void {
  const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${text.slice(0, 1500)}`}`);
  if (!ok) {
    failures.push(name);
  }
}

/**
 * @summary The end of a program.
 */
interface IEnd {
  /** The exit code. */
  readonly status: number | null;
  /** Everything that it wrote. */
  readonly text: string;
}

/**
 * @summary Runs a program, while the registry of this process answers.
 * @param {string} program The program.
 * @param {readonly string[]} args The arguments: plain words.
 * @param {string} cwd The working folder.
 * @param {NodeJS.ProcessEnv} [env] The environment.
 * @returns {Promise<IEnd>} The exit code and the output.
 */
function start(
  program: string,
  args: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<IEnd> {
  const isCommandFile = process.platform === 'win32' && program === 'pnpm';
  return new Promise((done, fail) => {
    const child = spawn(
      isCommandFile ? [program, ...args].join(' ') : program,
      isCommandFile ? [] : args,
      { cwd, env, shell: isCommandFile },
    );
    let text = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (chunk: string) => {
        text += chunk;
      });
    }
    child.on('error', fail);
    child.on('close', (status) => done({ status, text }));
  });
}

/**
 * @summary What a client sends for a new version.
 */
interface IPublishBody {
  /** The name of the package. */
  readonly name: string;
  /** The npm tags. */
  readonly 'dist-tags': Readonly<Record<string, string>>;
  /** The manifests, by version. */
  readonly versions: Readonly<Record<string, Record<string, unknown>>>;
  /** The tarballs, by file name. */
  readonly _attachments: Readonly<
    Record<
      string,
      Readonly<{
        /** The file, in base64. */
        data: string;
      }>
    >
  >;
}

/**
 * @summary A registry in memory.
 */
interface ITestRegistry {
  /** The address. */
  readonly url: string;
  /** What was published, by package name. */
  readonly published: ReadonlyMap<string, IPublishBody>;
  /** The `Authorization` header of each publish. */
  readonly tokens: readonly string[];
  /** Stops the server. */
  readonly close: () => Promise<void>;
}

/**
 * @summary Starts a registry that keeps the packages in memory.
 * @returns {Promise<ITestRegistry>} The registry.
 */
async function startRegistry(): Promise<ITestRegistry> {
  const published = new Map<string, IPublishBody>();
  const tokens: string[] = [];
  let url = '';
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      if (request.method === 'PUT') {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as IPublishBody;
        published.set(body.name, body);
        tokens.push(request.headers.authorization ?? 'none');
        response.writeHead(201).end('{}');
        return;
      }
      const [, name = '', file] = /^\/(@[^/]+\/[^/]+)(?:\/-\/(.+))?$/.exec(path) ?? [];
      const body = published.get(name);
      if (body === undefined) {
        response.writeHead(404).end('{}');
        return;
      }
      const [data] = Object.values(body._attachments);
      if (file !== undefined) {
        response.end(Buffer.from(data?.data ?? '', 'base64'));
        return;
      }
      const versions = Object.fromEntries(
        Object.entries(body.versions).map(([version, manifest]) => [
          version,
          {
            ...manifest,
            dist: {
              ...(manifest.dist as object),
              tarball: `${url}${name}/-/${name.split('/')[1]}-${version}.tgz`,
            },
          },
        ]),
      );
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ name, 'dist-tags': body['dist-tags'], versions }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  return {
    url,
    published,
    tokens,
    close: () =>
      new Promise((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}

/**
 * @summary Returns the paths of the files in a tarball.
 * @param {Buffer} tarball The file.
 * @returns {string[]} The paths, with no `package/` at the start.
 */
function tarballPaths(tarball: Buffer): string[] {
  const tar = gunzipSync(tarball);
  const text = (start: number, length: number): string =>
    tar.toString('utf8', start, start + length).replace(/\0.*$/s, '');
  const paths: string[] = [];
  let long = '';
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0;) {
    const size = Number.parseInt(text(at + 124, 12).trim() || '0', 8);
    const kind = text(at + 156, 1);
    if (kind === 'x') {
      // The record of a path that is too long for the header.
      long = / path=(.*)\n/.exec(tar.toString('utf8', at + 512, at + 512 + size))?.[1] ?? '';
    } else {
      const prefix = text(at + 345, 155);
      const path = long === '' ? `${prefix === '' ? '' : `${prefix}/`}${text(at, 100)}` : long;
      paths.push(path.replace(/^package\//, ''));
      long = '';
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return paths;
}

/**
 * @summary Checks what is in each package.
 * @param {ITestRegistry} registry The registry with the packages.
 * @returns {void}
 */
function checkContents(registry: ITestRegistry): void {
  const packages = releasePackages();
  record(
    'every package is published, with the token of the script',
    packages.every(({ manifest }) => registry.published.has(manifest.name)) &&
      registry.published.size === packages.length &&
      registry.tokens.every((token) => token === 'Bearer a-token-for-the-test'),
    { published: [...registry.published.keys()], tokens: [...new Set(registry.tokens)] },
  );
  for (const [name, body] of registry.published) {
    const [manifest = {}] = Object.values(body.versions);
    const [file] = Object.values(body._attachments);
    const paths = tarballPaths(Buffer.from(file?.data ?? '', 'base64'));
    const wrong = paths.filter((path) =>
      /^(?:src|test|node_modules)\/|(?:^|\/)(?:\.env|\.npmrc|start\.ts)|\.tsbuildinfo$/.test(path),
    );
    const targets = JSON.stringify([manifest.main, manifest.types, manifest.exports, manifest.bin])
      .match(/\.\/[^"]+\.\w+(?=")/g)
      ?.map((path) => path.slice(2));
    const missing = [
      ...(targets ?? []),
      'README.md',
      'LICENSE',
      'getting-started.md',
      'dist/index.js',
    ].filter((path) => !paths.includes(path));
    const strange = Object.entries((manifest.dependencies ?? {}) as Record<string, string>).filter(
      ([, range]) => !/^[\^~]?\d/.test(range),
    );
    record(
      `${name}: ${paths.length} files, with each entry point, and no source or address`,
      wrong.length === 0 && missing.length === 0 && strange.length === 0,
      { wrong, missing, strange },
    );
  }
}

/**
 * @summary Writes the empty project: a small library with a page that needs a sign-in, and a file that imports every package.
 * @param {string} dir The folder.
 * @param {string} registry The address of the registry.
 * @returns {void}
 */
function writeProject(dir: string, registry: string): void {
  const packages = releasePackages().map(({ manifest }) => manifest);
  const json = (value: unknown): string => JSON.stringify(value, null, 2);
  const files: Readonly<Record<string, string>> = {
    '.npmrc': `@tsdocurator:registry=${registry}\n`,
    // The packages are some seconds old, and pnpm waits one day by default.
    'pnpm-workspace.yaml': 'minimumReleaseAge: 0\npackages: []\n',
    'package.json': json({
      name: 'my-lib',
      version: '1.2.3',
      type: 'module',
      exports: './src/index.ts',
      devDependencies: {
        ...Object.fromEntries(packages.map(({ name, version }) => [name, version])),
        '@types/node': '^24.0.0',
        typescript: 'npm:@typescript/typescript6@6.0.2',
      },
    }),
    'tsconfig.json': json({
      compilerOptions: {
        target: 'ES2023',
        module: 'nodenext',
        strict: true,
        noEmit: true,
        types: [],
      },
      include: ['src'],
    }),
    'src/index.ts':
      '/** Adds two numbers. See {@link Point}. */\nexport const add = (a: number, b: number): number => a + b;\n\n/** A point. */\nexport interface Point {\n  /** The place. */\n  readonly x: number;\n}\n',
    'README.md': '# My library\n\nUse {@link add}.\n',
    'docs/PLAN.md': '# The plan\n\nA secret.\n',
    'docs/EXAMPLES.md': '# Examples\n',
    'sign-in.js': 'export const handlers = { login() {}, refresh() {}, restore: () => null };\n',
    'app.config.json': json({ title: 'My library' }),
    'tsdocurator.config.json': json({
      playground: { server: 'ws://127.0.0.1:4280' },
      signIn: { protect: ['docs/PLAN.md'], handlers: 'sign-in.js', content: '/protected/' },
    }),
    // The types of each entry point, with the check of the libraries on.
    'types/tsconfig.json': json({
      compilerOptions: {
        target: 'ES2023',
        lib: ['ES2023', 'DOM', 'DOM.Iterable'],
        module: 'nodenext',
        strict: true,
        exactOptionalPropertyTypes: true,
        noEmit: true,
        types: ['node'],
        skipLibCheck: false,
      },
      include: ['*.ts'],
    }),
    'types/index.ts': `${packages
      .map(({ name }, index) => `import * as p${index} from '${name}';`)
      .join(
        '\n',
      )}\nimport type { IDocModel } from '@tsdocurator/core/model';\nexport const all: unknown[] = [${packages
      .map((_each, index) => `p${index}`)
      .join(', ')}];\nexport type Model = IDocModel;\n`,
    'load.mjs': `for (const name of ${JSON.stringify(
      packages.flatMap(({ name }) => {
        const { exports } = JSON.parse(
          readFileSync(
            join(ROOT, 'packages', name.split('/')[1] as string, 'package.json'),
            'utf8',
          ),
        ) as {
          /** The entry points. */
          readonly exports: object;
        };
        return Object.keys(exports)
          .filter((path) => !path.endsWith('.json'))
          .map((path) => join(name, path).replaceAll('\\', '/'));
      }),
    )}) {
  const module = await import(name);
  console.log(name, Object.keys(module).length);
}
`,
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}

/**
 * @summary Reads every file of a folder.
 * @param {string} dir The folder.
 * @returns {Map<string, string>} The text of each file, by path.
 */
function readTree(dir: string): Map<string, string> {
  return new Map(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = join(entry.parentPath, entry.name);
        return [path.slice(dir.length + 1).replaceAll('\\', '/'), readFileSync(path, 'utf8')];
      }),
  );
}

/**
 * @summary Uses the installed packages: the entry points, the types and the commands.
 * @param {string} dir The folder of the project.
 * @returns {Promise<void>}
 */
async function checkUse(dir: string): Promise<void> {
  const node = process.execPath;
  const installed = join(dir, 'node_modules', '@tsdocurator');
  const env = { ...process.env, SOURCE_DATE_EPOCH: '1767225600' };
  const [load, types, built, source, help] = await Promise.all([
    start(node, ['load.mjs'], dir),
    start(node, ['node_modules/typescript/lib/tsc.js', '-p', 'types'], dir),
    start(
      node,
      [join(installed, 'cli', 'dist', 'bin.js'), 'build', '.', '--out', 'site'],
      dir,
      env,
    ),
    start(
      node,
      [join(ROOT, 'packages', 'cli', 'src', 'bin.ts'), 'build', '.', '--out', 'site-of-source'],
      dir,
      env,
    ),
    start(node, [join(installed, 'runner', 'dist', 'bin.js'), '--help'], dir),
  ]);
  record('every entry point loads', load.status === 0, load.text);
  record(
    'the types of every package compile, with the check of the libraries',
    types.status === 0,
    types.text,
  );
  record('the command builds a site, with worker threads', built.status === 0, built.text);
  record('tsdocurator-runner starts', help.status === 0 && help.text.includes('Usage:'), help.text);
  for (const command of ['tsdocurator', 'tsdocurator-runner']) {
    record(
      `the command ${command} is there`,
      existsSync(join(dir, 'node_modules', '.bin', command)),
    );
  }
  if (built.status === 0 && source.status === 0) {
    for (const part of ['', '-protected']) {
      const actual = readTree(join(dir, `site${part}`));
      const expected = readTree(join(dir, `site-of-source${part}`));
      const different = [...new Set([...actual.keys(), ...expected.keys()])].filter(
        (path) => actual.get(path) !== expected.get(path),
      );
      record(
        `the ${part === '' ? 'public' : 'protected'} folder is the same as from the source (${actual.size} files)`,
        actual.size > 0 && different.length === 0,
        different,
      );
    }
  } else {
    record('the source builds the same project', source.status === 0, source.text);
  }

  // npm leaves some files out of a package, such as .gitignore, so the templates can differ.
  const places = ['app-of-package', 'app-of-source'];
  const bins = [
    join(installed, 'cli', 'dist', 'bin.js'),
    join(ROOT, 'packages', 'cli', 'src', 'bin.ts'),
  ];
  const apps = await Promise.all(
    bins.map((bin, index) =>
      start(
        node,
        [
          ...[bin, 'create-app', '.', '--config', 'app.config.json', '--framework', 'vue'],
          ...['--app', `${places[index]}/docs-app`, '--workers', '0'],
        ],
        dir,
        env,
      ),
    ),
  );
  const [ofPackage, ofSource] = places.map((place) => readTree(join(dir, place)));
  const changed = [...new Set([...(ofPackage?.keys() ?? []), ...(ofSource?.keys() ?? [])])].filter(
    (path) => ofPackage?.get(path) !== ofSource?.get(path),
  );
  record(
    `create-app writes the same project as from the source (${ofPackage?.size} files)`,
    apps.every(({ status }) => status === 0) &&
      ofPackage?.has('docs-app/.gitignore') === true &&
      changed.length === 0,
    { text: apps.map(({ text }) => text), changed },
  );

  // The other templates have files with names such as [...path].astro, which a package must keep.
  const code = `const { createApp, FRAMEWORKS } = await import(process.argv[1]);
    for (const framework of FRAMEWORKS)
      createApp({ app: process.argv[2] + '/' + framework, root: '.', framework, title: 'x' });`;
  const entries = [
    join(installed, 'app', 'dist', 'index.js'),
    join(ROOT, 'packages', 'app', 'src', 'index.ts'),
  ];
  const templates = ['templates-of-package', 'templates-of-source'];
  const made = await Promise.all(
    entries.map((entry, index) =>
      start(
        node,
        [
          ...['--input-type=module', '-e', code],
          ...[pathToFileURL(entry).href, templates[index] as string],
        ],
        dir,
        env,
      ),
    ),
  );
  const [packed, own] = templates.map((place) => [...readTree(join(dir, place))].sort());
  record(
    `the package has every template (${packed?.length} files)`,
    made.every(({ status }) => status === 0) &&
      (packed?.length ?? 0) > 0 &&
      JSON.stringify(packed) === JSON.stringify(own),
    { text: made.map(({ text }) => text) },
  );
}

/**
 * @summary Runs the check.
 * @returns {Promise<number>} The exit code.
 */
async function main(): Promise<number> {
  const registry = await startRegistry();
  const dir = mkdtempSync(join(tmpdir(), 'tsdocurator-packages-'));
  try {
    const published = await start(
      process.execPath,
      [join(ROOT, 'scripts', 'publish.ts'), '--registry', registry.url],
      ROOT,
    );
    record(
      'the packages build, and the script publishes them',
      published.status === 0,
      published.text,
    );
    if (published.status === 0) {
      checkContents(registry);
      writeProject(dir, registry.url);
      const install = await start('pnpm', ['install', '--ignore-scripts', '--prefer-offline'], dir);
      record('pnpm installs them in an empty project', install.status === 0, install.text);
      if (install.status === 0) {
        await checkUse(dir);
      }
    }
  } finally {
    await registry.close();
    if (process.argv.includes('--keep')) {
      console.log(`The project is in ${dir}.`);
    } else {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
  console.log(
    failures.length === 0 ? '\nEvery check passes.' : `\n${failures.length} checks fail.`,
  );
  return failures.length === 0 ? 0 : 1;
}

process.exitCode = await main();
