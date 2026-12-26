/**
 * @fileoverview
 * @summary Tests of the reference server: who can use it, what a program can reach, and where packages come from.
 * @author MathAid
 */

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  ERROR_CODE,
  environmentHash,
  manifestText,
  openChannel,
  sandboxPage,
} from '@tsdocurator/runner-protocol';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket as WebSocketClient } from 'ws';

import { serveRunner, type IRunningRunner } from '../src/index.ts';
import { connect, type ITestClient } from './helpers.ts';

/** The pnpm fixture. */
const FIXTURE = fileURLToPath(new URL('../../../fixtures/pnpm-workspace', import.meta.url));

/** A folder for the files of the tests. */
const work = mkdtempSync(join(tmpdir(), 'tsdocurator-runner-test-'));

/** The folder of the runs. Other test files run programs at the same time, so the shared folder has their runs too. */
const temporary = join(work, 'tmp');

/** The variables that `os.tmpdir` reads. */
const TEMPORARY_VARIABLES = ['TMPDIR', 'TEMP', 'TMP'] as const;

/** The values of {@linkcode TEMPORARY_VARIABLES} before the tests. */
const saved = TEMPORARY_VARIABLES.map((name) => [name, process.env[name]] as const);

/** The manifest of the test environment, with one package from a folder and one of the workspace. */
const manifest = `{\r\n  "dependencies": ${JSON.stringify({
  'fx-dependency': `file:${join(work, 'dependency').replaceAll('\\', '/')}`,
  '@fx/lib-barrels': '99.0.0',
})}\r\n}\r\n`;

/** The server. */
let runner: IRunningRunner;

/** A client of the server. */
let client: ITestClient;

beforeAll(async () => {
  mkdirSync(temporary);
  for (const name of TEMPORARY_VARIABLES) {
    process.env[name] = temporary;
  }
  mkdirSync(join(work, 'dependency'));
  writeFileSync(
    join(work, 'dependency', 'package.json'),
    JSON.stringify({ name: 'fx-dependency', version: '1.0.0', main: 'index.js' }),
  );
  writeFileSync(join(work, 'dependency', 'index.js'), "module.exports = { from: 'dependency' };\n");
  writeFileSync(join(work, 'environment.json'), manifest);
  writeFileSync(join(work, 'secret.json'), '{"secret":"do-not-show"}');
  runner = await serveRunner({
    port: 0,
    workspace: FIXTURE,
    environments: [join(work, 'environment.json')],
    cache: join(work, 'cache'),
    origins: ['https://docs.example.com'],
    maxRuns: 16,
    limits: { runs: 8 },
  });
  client = await connect(runner.url);
});

afterAll(async () => {
  client.close();
  await runner.close();
  for (const [name, value] of saved) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
  rmSync(work, { recursive: true, force: true });
});

/**
 * @summary Sends a GET request with its own headers, and returns the status and the headers.
 * @param {Readonly<Record<string, string>>} headers The headers.
 * @param {string} [method] The method.
 * @param {string} [path] The path.
 * @returns {Promise<string>} The status and the `Access-Control-Allow-Origin` header.
 */
function status(
  headers: Readonly<Record<string, string>>,
  method = 'GET',
  path = '/',
): Promise<string> {
  const { hostname, port } = new URL(runner.url);
  return new Promise((resolve, reject) => {
    const call = httpRequest({ hostname, port, method, path, headers }, (response) => {
      response.resume();
      resolve(`${response.statusCode} ${response.headers['access-control-allow-origin'] ?? '-'}`);
    });
    call.on('error', reject);
    call.end();
  });
}

describe('who can use the server', () => {
  it('accepts the sites of this computer, the sites on the list, and programs', async () => {
    expect(await status({ origin: 'http://localhost:4173' })).toBe('200 http://localhost:4173');
    expect(await status({ origin: 'https://docs.example.com' })).toBe(
      '200 https://docs.example.com',
    );
    expect(await status({})).toBe('200 -');
  });

  it.each([
    'https://attacker.example',
    'http://docs.example.com',
    'https://docs.example.com.attacker.example',
    'http://localhost.attacker.example',
    'http://127.0.0.1.attacker.example',
    'null',
    'not an origin',
  ])('refuses a page of %s on both transports', async (origin) => {
    expect(await status({ origin })).toBe('403 -');
    for (const transport of ['websocket', 'http'] as const) {
      await expect(
        openChannel(runner.url, { transport, origin, onMessage: () => {} }),
      ).rejects.toThrow();
    }
  });

  it('refuses a request for another host name, so DNS rebinding does not work', async () => {
    const { port } = new URL(runner.url);
    expect(await status({ host: `attacker.example:${port}` })).toBe('403 -');
    expect(await status({ host: `localhost:${port}` })).toBe('200 -');
  });

  it('answers the question of a browser before a POST', async () => {
    expect(await status({ origin: 'https://docs.example.com' }, 'OPTIONS')).toBe(
      '204 https://docs.example.com',
    );
    expect(await status({ origin: 'https://attacker.example' }, 'OPTIONS')).toBe('403 -');
  });

  it('refuses a message for a session that is not there', async () => {
    expect(await status({}, 'POST', '/?session=none')).toBe('404 -');
  });
});

describe('the sandbox page', () => {
  /** The host name and the port of the page. */
  const place = (): string => new URL(runner.sandbox ?? '').host;

  it('has a host name of its own, and only the sites of the server can show it', async () => {
    const { port } = new URL(runner.url);
    expect(runner.sandbox).toBe(`http://sandbox.localhost:${port}/`);
    const { response, text } = await new Promise<{
      /** The response. */
      readonly response: IncomingMessage;
      /** The body. */
      readonly text: string;
    }>((resolve, reject) => {
      httpRequest(
        { hostname: '127.0.0.1', port, path: '/settings', headers: { host: place() } },
        (response) => {
          let text = '';
          response.setEncoding('utf8');
          response.on('data', (chunk: string) => (text += chunk));
          response.on('end', () => resolve({ response, text }));
        },
      )
        .on('error', reject)
        .end();
    });
    expect(response.statusCode).toBe(200);
    expect(text).toBe(sandboxPage(runner.sandbox ?? ''));
    expect(response.headers).toMatchObject({
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy':
        'frame-ancestors https://docs.example.com http://localhost:* http://127.0.0.1:* https://localhost:*',
      'origin-agent-cluster': '?1',
    });
    expect(await status({ host: place() }, 'POST')).toBe('405 -');
  });

  it('cannot use the server: neither its origin nor its host name has a runner', async () => {
    const origin = new URL(runner.sandbox ?? '').origin;
    expect(await status({ origin })).toBe('403 -');
    for (const transport of ['websocket', 'http'] as const) {
      await expect(
        openChannel(runner.url, { transport, origin, onMessage: () => {} }),
      ).rejects.toThrow();
    }
    const socket = new WebSocketClient(runner.url, { headers: { host: place() } });
    await expect(
      new Promise((resolve, reject) => {
        socket.on('open', resolve);
        socket.on('error', reject);
      }),
    ).rejects.toThrow('403');
  });

  it('refuses the host name of the runner or of a site', async () => {
    for (const options of [
      { sandbox: 'http://localhost:4280/' },
      { sandbox: 'https://run.example.com/', hosts: ['run.example.com'] },
      { sandbox: 'https://docs.example.com:8443/', origins: ['https://docs.example.com'] },
    ]) {
      await expect(serveRunner({ ...options, port: 0 }), options.sandbox).rejects.toThrow(
        'needs a host name of its own',
      );
    }
  });

  it('has the address of the options, behind a proxy', async () => {
    const other = await serveRunner({ port: 0, sandbox: 'https://docs-sandbox.example.net' });
    try {
      expect(other.sandbox).toBe('https://docs-sandbox.example.net/');
    } finally {
      await other.close();
    }
  });
});

describe('what a program can reach', () => {
  it('cannot read a file, start a program, write a file, or see the variables of the server', async () => {
    const secret = join(work, 'secret.json');
    const { stdout, exit } = await client.run({
      'main.ts': `import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const attempt = (name: string, action: () => unknown): void => {
  try { action(); console.log(name, 'worked'); } catch (error) { console.log(name, (error as { code: string }).code); }
};
attempt('read', () => readFileSync(${JSON.stringify(secret)}));
attempt('write', () => writeFileSync('new.txt', 'x'));
attempt('spawn', () => { const { error } = spawnSync('node'); if (error) throw error; });
// The bundler cannot see this path, so the process gets it.
const name = [${JSON.stringify(pathToFileURL(secret).href)}, ''].join('');
await import(name, { with: { type: 'json' } }).then(() => console.log('import worked'), (error) => console.log('import', error.code));
console.log(Object.keys(process.env).filter((key) => /^(npm_|VITEST|NODE_|PNPM|APPDATA|HOME$)/i.test(key)).length, 'variables');
`,
    });
    expect(exit?.code).toBe(0);
    expect(stdout).toBe(
      'read ERR_ACCESS_DENIED\nwrite ERR_ACCESS_DENIED\nspawn ERR_ACCESS_DENIED\nimport ERR_ACCESS_DENIED\n0 variables\n',
    );
  });

  it.each([
    join(work, 'secret.json').replaceAll('\\', '/'),
    `file:///${join(work, 'secret.json').replaceAll('\\', '/').replace(/^\//, '')}`,
    '../secret.json',
    '@fx/lib-barrels/../../package.json',
    'tsdocurator-run:/main.ts',
    'https://example.com/a.js',
    'data:text/javascript,export default 1',
    '#internal',
  ])('cannot make the bundler read %s', async (path) => {
    for (const code of [
      `import x from '${path}';\nconsole.log(x);`,
      `console.log(await import('${path}'));`,
    ]) {
      const { error } = await client.run({ 'main.ts': code });
      expect(error?.code).toBe(ERROR_CODE.COMPILE_FAILED);
      expect(JSON.stringify(error)).not.toContain('do-not-show');
    }
  });

  it('shows no path and no user of the server', async () => {
    const { stdout, stderr } = await client.run({
      'main.ts': `interface IBox { value: string }
console.log(process.cwd(), import.meta.url, process.argv[1], { path: process.cwd() });
console.log(Object.values(process.env).join(' '));
const box: IBox = { value: 'bad' };
throw new TypeError(box.value);
`,
    });
    const all = stdout + stderr;
    expect(all).not.toContain('tsdocurator-run-');
    expect(all).not.toContain(userInfo().username);
    expect(all).not.toContain(encodeURIComponent(userInfo().username));
    // The stack trace has the line of the source, not of the bundle.
    expect(stderr).toContain('(main.ts:5:7)');
  });

  it('leaves no folder of a run behind, and ends the runs of a client that goes away', async () => {
    const folders = (): string[] =>
      readdirSync(temporary).filter((name) => name.startsWith('tsdocurator-run-'));
    const other = await connect(runner.url);
    const runs = Array.from({ length: 8 }, () =>
      other.run({ 'main.ts': 'setInterval(() => {}, 1000);' }),
    );
    void Promise.allSettled(runs);
    await other.request('ping', undefined);
    // Without a folder here, the test would look at the wrong place and always pass.
    await expect.poll(() => folders().length, { timeout: 8000 }).toBeGreaterThan(0);
    other.close();
    await expect.poll(folders, { timeout: 8000 }).toEqual([]);
  }, 15_000);
});

describe('where packages come from', () => {
  it('uses the source of the workspace, and the other files of the run', async () => {
    const { stdout, stderr } = await client.run({
      'main.ts': `import * as lib from '@fx/lib-barrels';\nimport { twice } from './math/twice.js';\nconsole.log(Object.keys(lib).length > 0, twice(4));\n`,
      'math/twice.ts': `export const twice = (value: number): number => value * 2;\n`,
    });
    expect(stderr).toBe('');
    expect(stdout).toBe('true 8\n');
  });

  it('installs an environment one time, without the packages of the workspace', async () => {
    const text = manifestText(manifest);
    const hash = environmentHash(text);
    const files = {
      'main.ts': `import dependency from 'fx-dependency';\nimport * as lib from '@fx/lib-barrels';\nconsole.log(dependency.from, Object.keys(lib).length > 0);\n`,
    };
    expect((await client.run(files, { environment: hash })).error?.code).toBe(
      ERROR_CODE.UNKNOWN_ENVIRONMENT,
    );
    // Version 99 of the workspace package is in no registry, so the install must leave it out.
    const first = await client.request('environment/prepare', { hash, manifest: text });
    expect(first.result).toEqual({ hash, cached: false });
    const second = await client.request('environment/prepare', { hash, manifest: text });
    expect(second.result).toEqual({ hash, cached: true });
    expect((await client.run(files, { environment: hash })).stdout).toBe('dependency true\n');
  }, 60_000);

  it('refuses the manifest of a client', async () => {
    const text = '{"dependencies":{"left-pad":"1.3.0"}}';
    const { error } = await client.request('environment/prepare', {
      hash: environmentHash(text),
      manifest: text,
    });
    expect(error?.code).toBe(ERROR_CODE.UNKNOWN_ENVIRONMENT);
  });

  it('puts every package in the module for the page, and refuses the modules of Node.js there', async () => {
    const web = { runtime: 'web' };
    const good = await client.run(
      { 'main.ts': `import * as lib from '@fx/lib-barrels';\nconsole.log(lib);\n` },
      web,
    );
    expect(good.module).not.toMatch(/^\s*import\b/m);
    const bad = await client.run(
      { 'main.ts': `import fs from 'node:fs';\nconsole.log(fs);\n` },
      web,
    );
    expect(bad.error?.data?.diagnostics?.[0]?.message).toContain('"node:fs"');
  });
});

describe('the problems of a source', () => {
  it('have the file, the line and the column, with no colors', async () => {
    const { error } = await client.run({
      'main.ts': `import './lib/broken.ts';\n`,
      'lib/broken.ts': `const fine = 1;\nconst value = ;\n`,
    });
    expect(error?.data?.diagnostics).toEqual([
      { message: 'Unexpected token', file: 'lib/broken.ts', line: 2, column: 15 },
    ]);
  });

  it('name a package that the server does not have', async () => {
    const { error } = await client.run({ 'main.ts': `import 'no-such-package';\n` });
    expect(error?.data?.diagnostics?.[0]?.message).toBe(
      'The server does not have the package "no-such-package".',
    );
  });
});

describe('the options', () => {
  it('refuse an origin that is not an origin', async () => {
    await expect(serveRunner({ port: 0, origins: ['ftp://a.example'] })).rejects.toThrow(TypeError);
  });

  it('refuse a manifest that is not JSON', async () => {
    const file = join(work, 'broken.json');
    writeFileSync(file, '{');
    await expect(serveRunner({ port: 0, environments: [file] })).rejects.toThrow(SyntaxError);
    expect(readFileSync(file, 'utf8')).toBe('{');
  });
});
