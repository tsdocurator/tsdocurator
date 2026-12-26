/**
 * @fileoverview
 * @summary Tests of `create-app`, `build --app` and `upgrade-app`: the records have the same parts as the static pages, and the exit codes.
 * @author MathAid
 */

import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IPageRecord, IRedirectRecord } from '@tsdocurator/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { run } from '../src/index.ts';
import {
  capture,
  installedPnpmFixture,
  TYPESCRIPT_FROM,
  type IInstalledFixture,
} from './helpers.ts';
import { textTree } from './versioned-site.ts';

/**
 * @summary The workspace. The app is in it, as `create-app` does by default.
 * @type {IInstalledFixture}
 */
let fixture: IInstalledFixture;

/**
 * @summary The folder of the static site.
 * @type {string}
 */
let out: string;

/**
 * @summary The result of a command.
 */
interface IResult {
  /** The exit code. */
  readonly code: number;
  /** The text on standard output. */
  readonly out: string;
  /** The text on standard error. */
  readonly err: string;
}

/**
 * @summary Runs a command on the workspace.
 * @param {string} command The command.
 * @param {readonly string[]} args The other arguments.
 * @returns {Promise<IResult>} The result.
 */
async function cli(command: string, ...args: readonly string[]): Promise<IResult> {
  const output = capture();
  const typescript = join(TYPESCRIPT_FROM, 'node_modules', 'typescript');
  const code = await run(
    [command, fixture.dir, '--workers', '0', '--typescript', typescript, ...args],
    output,
  );
  return { code, out: output.out(), err: output.err() };
}

/**
 * @summary Writes a config file beside the config of the workspace.
 * @param {string} name The name of the file.
 * @param {object} config The config.
 * @returns {string} The path.
 */
function configFile(name: string, config: object): string {
  const path = join(fixture.dir, name);
  writeFileSync(path, JSON.stringify(config));
  return path;
}

/**
 * @summary Reads a file of the data of the app.
 * @param {string} path The path.
 * @returns {string} The text.
 */
function data(path: string): string {
  return readFileSync(join(fixture.dir, 'docs-app/public/tsdocurator-data', path), 'utf8');
}

beforeAll(async () => {
  fixture = installedPnpmFixture();
  out = mkdtempSync(join(tmpdir(), 'tsdocurator-static-'));
  const site = await cli('build', '--out', out, '--version-name', '1.0.0', '--title', 'Fixture');
  const app = await cli(
    'create-app',
    ...['--framework', 'vue', '--version-name', '1.0.0', '--title', 'Fixture'],
  );
  expect([site.code, app.code], site.err + app.err).toEqual([0, 0]);
  expect(app.out).toContain('npm run dev');
}, 120_000);

afterAll(() => {
  fixture.remove();
  rmSync(out, { recursive: true, force: true });
});

describe('create-app', () => {
  it('writes a record for every page of the static site, with the same parts', () => {
    const pages = [...textTree(out)].filter(([path]) => path.endsWith('.html'));
    expect(pages.length).toBeGreaterThan(40);
    for (const [path, html] of pages) {
      const record = JSON.parse(data(`${path}.json`)) as IPageRecord | IRedirectRecord;
      if ('redirect' in record) {
        expect(html, path).toContain('http-equiv="refresh"');
        continue;
      }
      for (const part of [
        record.header,
        record.main,
        record.sidebar?.html ?? '',
        record.rail?.html ?? '',
      ]) {
        expect(html.includes(part), path).toBe(true);
      }
    }
  });

  it('writes a page for an address that is not there, and the start with each language', () => {
    const missing = JSON.parse(data('1.0.0/en/404.html.json')) as IPageRecord;
    expect(missing.main).toContain('Page not found');
    expect(JSON.parse(data('index.html.json'))).toMatchObject({
      redirect: '1.0.0/en/index.html',
      locales: { en: '1.0.0/en/index.html' },
    });
    expect(JSON.parse(data('latest/en/tree.html.json'))).toMatchObject({
      redirect: '1.0.0/en/tree.html',
    });
  });

  it('refuses a folder with files, a missing framework and an unknown one', async () => {
    const results = [
      await cli('create-app', '--framework', 'vue'),
      await cli('create-app', '--app', join(out, 'new')),
      await cli('create-app', '--app', join(out, 'new'), '--framework', 'ember'),
    ];
    expect(results.map(({ code, err }) => [code, err.split('\n')[0]])).toEqual([
      [2, expect.stringContaining('has files')],
      [2, expect.stringContaining('needs a framework')],
      [2, expect.stringContaining('no template for "ember"')],
    ]);
    expect(existsSync(join(out, 'new'))).toBe(false);
  });

  it('leaves no project when the code has no docs to read', async () => {
    const bad = configFile('bad.json', { title: 1 });
    const app = join(out, 'unfinished');
    const { code } = await cli('create-app', '--framework', 'vue', '--app', app, '--config', bad);
    expect(code).not.toBe(0);
    expect(existsSync(app)).toBe(false);
  });
});

describe('build --app', () => {
  it('leaves the app out of its own docs', async () => {
    // The pattern of the workspace has the app now.
    writeFileSync(
      join(fixture.dir, 'pnpm-workspace.yaml'),
      "packages:\n  - 'packages/*'\n  - 'docs-app'\n",
    );
    const { code, err } = await cli(
      'build',
      ...['--app', join(fixture.dir, 'docs-app'), '--version-name', '1.0.0', '--title', 'Fixture'],
    );
    expect(code, err).toBe(0);
    expect(data('1.0.0/en/index.html.json')).not.toContain('docs-app');
    expect(data('1.0.0/en/resources.html.json')).not.toContain('docs-app');
  });

  it('stops for a changed file with exit code 1, and replaces it with --force', async () => {
    const app = join(fixture.dir, 'docs-app');
    const client = join(app, 'src/tsdocurator/generated/client.js');
    appendFileSync(client, '// mine\n');
    const stopped = await cli('build', '--app', app, '--version-name', '1.0.0');
    expect([stopped.code, stopped.err]).toEqual([1, expect.stringContaining('client.js')]);
    const forced = await cli('build', '--app', app, '--version-name', '1.0.0', '--force');
    expect(forced.code, forced.err).toBe(0);
    expect(readFileSync(client, 'utf8')).not.toContain('// mine');
  });

  it('refuses a folder that is no project of tsdocurator', async () => {
    const { code, err } = await cli('build', '--app', join(fixture.dir, 'packages'));
    expect([code, err]).toEqual([2, expect.stringContaining('create-app')]);
    expect(readdirSync(join(fixture.dir, 'packages'))).not.toContain('public');
  });

  it('refuses options that do not work together', async () => {
    const app = join(fixture.dir, 'docs-app');
    const both = await cli('build', '--app', app, '--out', out);
    expect([both.code, both.err]).toEqual([2, expect.stringContaining('--app and --out')]);
    for (const [options, message] of [
      [['--app', app, '--out', out], '--app and --out'],
      [['--app', out], 'is not a framework project'],
    ] as const) {
      const output = capture();
      const code = await run(['releases', 'build', '--root', fixture.dir, ...options], output);
      expect([code, output.err()]).toEqual([2, expect.stringContaining(message)]);
    }
  });

  it('writes the page of the sandbox beside the project, not into its public folder (R-22)', async () => {
    const config = configFile('sandbox.json', {
      playground: { server: 'https://run.example.net/', sandbox: 'https://sandbox.example.net/' },
    });
    const app = join(fixture.dir, 'docs-app');
    const { code, err } = await cli('build', '--app', app, '--config', config);
    expect(code, err).toBe(0);
    expect(existsSync(`${app}-sandbox/index.html`)).toBe(true);
    expect(
      [...textTree(join(app, 'public')).keys()].filter((path) => /sandbox/.test(path)),
    ).toEqual([]);
  });
});

describe('upgrade-app', () => {
  it('has nothing to do for a new project, and refuses a folder that is no project', async () => {
    const results = [
      await cli('upgrade-app'),
      await cli('upgrade-app', '--app', join(fixture.dir, 'packages')),
    ];
    expect(results.map(({ code }) => code)).toEqual([0, 2]);
    expect(results[0]?.out).toContain('newest template already');
    expect(results[1]?.err).toContain('create-app');
  });

  it('brings a newer template, which a build speaks about, and names a conflict', async () => {
    const app = join(fixture.dir, 'docs-app');
    const file = join(app, '.tsdocurator/app.json');
    const record = JSON.parse(readFileSync(file, 'utf8')) as {
      /** The first copy of each file. */
      files: Record<string, string>;
    };
    const today = record.files['index.html'] ?? '';
    // The project looks as if an older template made it, and the user changed a file after that.
    for (const path of ['index.html', 'vite.config.ts']) {
      record.files[path] = `<!-- older -->\n${record.files[path] ?? ''}`;
      writeFileSync(join(app, path), record.files[path]);
    }
    writeFileSync(join(app, 'vite.config.ts'), '// mine\n');
    writeFileSync(file, JSON.stringify(record));

    const built = await cli('build', '--app', app, '--version-name', '1.0.0');
    expect([built.code, built.err]).toEqual([0, expect.stringContaining('upgrade-app')]);
    expect(readFileSync(join(app, 'index.html'), 'utf8')).toContain('older');

    const { code, out: text } = await cli('upgrade-app');
    expect(code, text).toBe(1);
    expect(text).toMatch(/^updated {3}index\.html$/m);
    expect(text).toMatch(/^conflict {2}vite\.config\.ts\n {10}One place has/m);
    expect(text).toContain('One file needs a decision of yours. Then:');
    expect(readFileSync(join(app, 'index.html'), 'utf8')).toBe(today);
    expect(readFileSync(join(app, 'vite.config.ts'), 'utf8')).toContain('// mine');
    expect((await cli('upgrade-app')).code).toBe(0);
  });
});
