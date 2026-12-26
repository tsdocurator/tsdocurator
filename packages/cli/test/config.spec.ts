/**
 * @fileoverview
 * @summary Tests of milestone M5.5: the config file in every format, its schema, the site options, and a build with a config.
 * @author MathAid
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ConfigError, configProblems, loadConfig, run, siteOptions } from '../src/index.ts';
import {
  TYPESCRIPT_FROM,
  capture,
  installedPnpmFixture,
  type IInstalledFixture,
} from './helpers.ts';

/**
 * @summary One property of a schema definition, as far as the tests read it.
 */
interface ISchemaProperty {
  /** The description that editors show. */
  readonly description?: string;
}

/**
 * @summary One definition of a schema, as far as the tests read it.
 */
interface ISchemaDefinition {
  /** The properties, by name. */
  readonly properties?: Readonly<Record<string, ISchemaProperty>>;
}

/**
 * @summary The config schema file, as far as the tests read it.
 */
interface ISchemaFile {
  /** The definitions of the schema, by type name. */
  readonly definitions: Readonly<Record<string, ISchemaDefinition>>;
}

/**
 * @summary The temporary folder of one test.
 * @type {string}
 */
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tsdocurator-config-'));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

/**
 * @summary Writes a file in the temporary folder.
 * @param {string} name The file name.
 * @param {string} text The content.
 * @returns {string} The path of the file.
 */
function write(name: string, text: string): string {
  const path = join(dir, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
}

describe('loadConfig', () => {
  it('gives an empty config to a workspace with no config file', async () => {
    expect(await loadConfig(dir)).toEqual({ config: {}, dir });
  });

  it('reads JSON with a $schema line', async () => {
    write(
      'tsdocurator.config.json',
      '\uFEFF{ "$schema": "./node_modules/@tsdocurator/cli/schema/config.schema.json", "title": "JSON" }',
    );
    const loaded = await loadConfig(dir);
    expect(loaded.config.title).toBe('JSON');
    expect(loaded.file).toBe(join(dir, 'tsdocurator.config.json'));
  });

  it('reads YAML with a yaml-language-server line', async () => {
    write(
      'tsdocurator.config.yml',
      '# yaml-language-server: $schema=./node_modules/@tsdocurator/cli/schema/config.schema.json\ntitle: YAML\nworkers: 0\nworkspace:\n  roles:\n    "examples/*": ignored\n',
    );
    const { config } = await loadConfig(dir);
    expect(config).toEqual({
      title: 'YAML',
      workers: 0,
      workspace: { roles: { 'examples/*': 'ignored' } },
    });
  });

  it('reads TypeScript and JavaScript modules, and prefers TypeScript', async () => {
    write('tsdocurator.config.mjs', 'export default { title: "MJS" };');
    expect((await loadConfig(dir)).config.title).toBe('MJS');
    write(
      'tsdocurator.config.ts',
      'const config: { readonly title: string } = { title: "TS" };\nexport default config;\n',
    );
    expect((await loadConfig(dir)).config.title).toBe('TS');
  });

  it('reads a file named on the command line, and refuses a missing one', async () => {
    mkdirSync(join(dir, 'configs'));
    write('configs/docs.yaml', 'title: Named');
    expect((await loadConfig(dir, join(dir, 'configs', 'docs.yaml'))).dir).toBe(
      join(dir, 'configs'),
    );
    await expect(loadConfig(dir, join(dir, 'missing.json'))).rejects.toThrow(/does not exist/);
  });

  it('reports every schema problem with its path', async () => {
    write('tsdocurator.config.json', '{ "titel": "typo", "workers": -1, "theme": { "fonts": 3 } }');
    const error = (await loadConfig(dir).catch((caught: unknown) => caught)) as ConfigError;
    expect(error).toBeInstanceOf(ConfigError);
    expect(error.problems).toContain('/: must NOT have additional properties "titel"');
    expect(error.problems).toContain('/workers: must be >= 0');
    expect(error.problems.some((problem) => problem.startsWith('/theme/fonts'))).toBe(true);
  });

  it('reports a file that cannot be parsed', async () => {
    write('tsdocurator.config.json', '{ broken');
    await expect(loadConfig(dir)).rejects.toThrow(/cannot be read/);
  });
});

describe('the config schema', () => {
  it('accepts every option of the docs, and describes the options for editors', () => {
    expect(
      configProblems({
        $schema: './node_modules/@tsdocurator/cli/schema/config.schema.json',
        title: 'Strata',
        out: 'site',
        version: '4.2.0',
        locales: { source: 'en', targets: ['fr', 'ar'], catalogs: 'i18n' },
        footer: '© 2026 Strata · MIT licence',
        playground: {
          server: 'wss://run.example.com/docs',
          sandbox: 'https://docs-sandbox.example.net/',
          runtimes: ['node', 'web'],
          environments: [{ manifest: 'docs/examples.package.json', files: ['packages/ui/**'] }],
        },
        typescript: 'typescript',
        workers: 2,
        workspace: {
          roles: { 'apps/*': 'application' },
          configs: { 'packages/js': 'packages/js/jsconfig.json' },
        },
        theme: {
          fonts: { stylesheet: 'fonts.css', heading: 'Georgia', body: 'Inter', code: 'Fira Code' },
          tokens: { base: { 'color.primary': '#7a3db8' }, dark: { 'color.primary': '#c9a6f2' } },
          accents: { brand: { label: 'Brand', light: '#7a3db8', dark: '#c9a6f2' } },
          icons: 'design/icons',
          iconOverrides: { class: 'design/class.svg' },
          css: 'design/site.css',
        },
        site: {
          header: { links: [{ label: 'Store', href: 'https://example.com', description: 'Buy' }] },
          social: { repository: 'https://example.com/repo' },
          news: { feed: 'https://example.com/news.json', count: 3 },
        },
      }),
    ).toEqual([]);
    expect(configProblems({ theme: { fonts: false } })).toEqual([]);
    // A runner has a web address, with no user name, password or token in it.
    for (const server of [
      'run.example.com',
      'javascript:alert(1)',
      'wss://me:secret@run.example.com',
    ]) {
      expect(configProblems({ playground: { server } }).join(), server).toContain(
        '/playground/server',
      );
    }
    for (const sandbox of ['/sandbox/', 'javascript:alert(1)', 'https://example.net/?a=1']) {
      expect(
        configProblems({ playground: { server: 'wss://run.example.com', sandbox } }).join(),
        sandbox,
      ).toContain('/playground/sandbox');
    }
    expect(configProblems({ playground: {} })[0]).toContain('server');
    const schema = JSON.parse(
      readFileSync(new URL('../schema/config.schema.json', import.meta.url), 'utf8'),
    ) as ISchemaFile;
    const top = schema.definitions['ITsdocuratorConfig']?.properties ?? {};
    expect(Object.values(top).every((property) => (property.description ?? '').length > 10)).toBe(
      true,
    );
  });
});

describe('siteOptions', () => {
  it('maps the theme: token values, font families, no font link, a CSS file and icon paths', async () => {
    write('extra.css', '.tdc-logo{border-radius:50%}');
    write(
      'tsdocurator.config.json',
      JSON.stringify({
        theme: {
          fonts: { stylesheet: false, body: 'Inter, sans-serif' },
          tokens: { base: { 'color.primary': '#7a3db8' } },
          css: 'extra.css',
          iconOverrides: { class: 'class.svg' },
        },
        footer: 'Footer',
      }),
    );
    const { options } = await siteOptions(await loadConfig(dir));
    expect(options.theme?.fonts).toBe(false);
    expect(options.theme?.tokens?.base['color.primary']).toBe('#7a3db8');
    expect(options.theme?.tokens?.base['font.family.body']).toBe('Inter, sans-serif');
    expect(options.theme?.tokens?.base['font.family.heading']).toContain('Instrument Serif');
    expect(options.theme?.css).toBe('.tdc-logo{border-radius:50%}');
    expect(options.theme?.iconOverrides?.['class']).toBe(join(dir, 'class.svg'));
    expect(options.footer).toBe('Footer');
  });

  it('refuses a token that the theme does not have', async () => {
    write(
      'tsdocurator.config.json',
      '{ "theme": { "tokens": { "dark": { "color.brnad": "#000" } } } }',
    );
    await expect(siteOptions(await loadConfig(dir))).rejects.toThrow(/no token "color.brnad"/);
  });

  it('reads a news file now, and warns when a feed cannot be read', async () => {
    write('news.md', '---\ntitle: Core 4.2\ndate: 2026-09-28\nlabel: Release\n---\n');
    write('tsdocurator.config.yaml', 'site:\n  news:\n    feed: news.md\n    count: 2\n');
    const { options, warnings } = await siteOptions(await loadConfig(dir));
    expect(options.news).toEqual({
      items: [{ title: 'Core 4.2', date: '2026-09-28', label: 'Release' }],
      count: 2,
    });
    expect(warnings).toEqual([]);
    write('tsdocurator.config.yaml', 'site:\n  news:\n    feed: missing.md\n');
    expect((await siteOptions(await loadConfig(dir))).warnings[0]).toContain('cannot be read');
  });

  it('reads the manifests of the playground, and refuses a file that is not one', async () => {
    write('examples.json', '{ "dependencies": {} }');
    write('.npmrc', '//registry.example.com/:_authToken=secret');
    const playground = {
      server: 'ws://127.0.0.1:4280',
      environments: [{ manifest: 'examples.json' }],
    };
    write('tsdocurator.config.json', JSON.stringify({ playground }));
    const { options, warnings } = await siteOptions(await loadConfig(dir));
    expect(options.playground).toEqual({
      server: 'ws://127.0.0.1:4280',
      environments: [{ manifest: '{ "dependencies": {} }' }],
    });
    expect(warnings).toEqual([]);
    for (const manifest of ['missing.json', '.npmrc']) {
      write(
        'tsdocurator.config.json',
        JSON.stringify({ playground: { ...playground, environments: [{ manifest }] } }),
      );
      const failure = siteOptions(await loadConfig(dir));
      await expect(failure, manifest).rejects.toThrow('/playground/environments/0/manifest');
      // The problem names the file, not its text.
      await expect(failure, manifest).rejects.not.toThrow(/secret/);
    }
  });

  it('warns about a runner that a page on https cannot use', async () => {
    write('tsdocurator.config.yaml', 'playground:\n  server: ws://run.example.com\n');
    expect((await siteOptions(await loadConfig(dir))).warnings).toEqual([
      'playground.server: a page on https cannot connect to ws://run.example.com. Use wss: or https:.',
    ]);
    write(
      'tsdocurator.config.yaml',
      'playground:\n  server: ws://127.0.0.1:4280\n  sandbox: http://sandbox.example.net/\n',
    );
    expect((await siteOptions(await loadConfig(dir))).warnings).toEqual([
      'playground.sandbox: a page on https cannot show http://sandbox.example.net/, and its programs do not get every kind of storage. Use https:.',
    ]);
    write(
      'tsdocurator.config.yaml',
      'playground:\n  server: ws://127.0.0.1:4280\n  sandbox: http://sandbox.localhost:4280/\n',
    );
    expect((await siteOptions(await loadConfig(dir))).warnings).toEqual([]);
  });
});

describe('tsdocurator build with a config', () => {
  /**
   * @summary The installed copy of the pnpm fixture.
   * @type {IInstalledFixture | undefined}
   */
  let fixture: IInstalledFixture | undefined;

  afterAll(() => fixture?.remove());

  it('takes the title, the output folder, the footer, the links and the news from the config', async () => {
    fixture = installedPnpmFixture();
    writeFileSync(
      join(fixture.dir, 'news.md'),
      '---\ntitle: Core 4.2 ships\ndate: 2026-09-28\nlabel: Release\n---\n',
    );
    writeFileSync(
      join(fixture.dir, 'tsdocurator.config.yaml'),
      [
        'title: Fixture docs',
        'out: site',
        'version: 2.0.0',
        'footer: Made for the tests.',
        'typescript: typescript',
        'workers: 0',
        'site:',
        '  header:',
        '    links:',
        '      - label: Store',
        '        href: https://example.com/store',
        '  news:',
        '    feed: news.md',
        '',
      ].join('\n'),
    );
    const output = capture();
    const cwd = process.cwd();
    process.chdir(TYPESCRIPT_FROM);
    try {
      // The config names "typescript"; it resolves from the config folder, which has none,
      // so the command line names it again from the folder of the tests.
      expect(await run(['build', fixture.dir, '--typescript', 'typescript'], output)).toBe(0);
    } finally {
      process.chdir(cwd);
    }
    const overview = readFileSync(join(fixture.dir, 'site', '2.0.0', 'en', 'index.html'), 'utf8');
    expect(overview).toContain('<title>Overview · Fixture docs</title>');
    expect(overview).toContain('<p>Made for the tests.</p>');
    expect(overview).toContain('<span>Store</span>');
    expect(overview).toContain('Core 4.2 ships');
  }, 180_000);

  it('writes the sandbox page beside the site, and never in it', async () => {
    write('package.json', '{ "name": "one", "version": "1.0.0", "exports": "./index.ts" }');
    write('tsconfig.json', '{ "files": ["index.ts"] }');
    write('index.ts', 'export const one = 1;');
    /** Builds the site with an address of the sandbox page. */
    const build = async (
      sandbox: string,
    ): Promise<{
      /** The exit code. */
      readonly code: number;
      /** The messages. */
      readonly messages: string;
    }> => {
      write(
        'tsdocurator.config.json',
        JSON.stringify({ out: 'site', playground: { server: 'wss://run.example.com', sandbox } }),
      );
      const output = capture();
      const args = ['build', dir, '--typescript', join(TYPESCRIPT_FROM, 'node_modules/typescript')];
      return { code: await run([...args, '--workers', '0'], output), messages: output.err() };
    };
    const page = join(dir, 'site-sandbox', 'index.html');

    const local = await build('http://sandbox.localhost:4280/');
    expect(local.code, local.messages).toBe(0);
    expect(existsSync(page)).toBe(false);

    const remote = await build('https://docs-sandbox.example.net/');
    expect(remote.code, remote.messages).toBe(0);
    expect(remote.messages).toContain('Put it at https://docs-sandbox.example.net/');
    expect(readFileSync(page, 'utf8')).toContain('data-origin="https://docs-sandbox.example.net"');

    // A folder of somebody else stays as it is.
    rmSync(join(dir, 'site-sandbox'), { recursive: true });
    write('site-sandbox/index.html', 'my page');
    const refused = await build('https://docs-sandbox.example.net/');
    expect(refused.code).toBe(1);
    expect(refused.messages).toContain('has files that tsdocurator did not make');
    expect(readFileSync(page, 'utf8')).toBe('my page');
  }, 60_000);

  it('says why no package could be read, and keeps the site that is there', async () => {
    write('package.json', '{ "name": "one", "version": "1.0.0", "exports": "./index.ts" }');
    write('tsconfig.json', '{ "files": ["index.ts"] }');
    write('index.ts', 'export const one = 1;');
    write('site/1.0.0/index.html', 'the good site');
    write('tsdocurator.config.json', '{ "typescript": "no-such-typescript", "out": "site" }');
    const output = capture();
    expect(await run(['build', dir], output)).toBe(1);
    expect(output.err()).toMatch(/error: .*No TypeScript "no-such-typescript"/);
    expect(output.err()).toContain('No package could be read');
    expect(readFileSync(join(dir, 'site/1.0.0/index.html'), 'utf8')).toBe('the good site');
  });

  it('stops with the problems of a broken config', async () => {
    write('tsdocurator.config.json', '{ "titel": "typo" }');
    const output = capture();
    expect(await run(['json', dir], output)).toBe(2);
    expect(output.err()).toContain('must NOT have additional properties "titel"');
  });
});
