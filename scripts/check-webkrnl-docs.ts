/**
 * @fileoverview
 * @summary The exit check of milestone M12: WebKrnl makes its docs with tsdocurator in place of TypeDoc, JSDoc and API Documenter.
 * @description
 * The script works in a copy of WebKrnl, so the repository of WebKrnl does not change:
 *
 * ```text
 *   git clone of the workspace --> a temporary folder
 *        |
 *        +-- package.json: "docs:site" is "tsdocurator build", and the three old tools go away
 *        +-- tsdocurator.config.yaml: the config of section "Use it for WebKrnl" of docs/WEBKRNL.md
 *        +-- pnpm add @tsdocurator/cli, from a registry in this process
 *        |
 *        v
 *   pnpm docs:site --> docs-site/ --> every export of every entry point has a page, and no link is broken
 * ```
 *
 * It then compares the site with the one that the source of this repository makes.
 *
 * ```bash
 * pnpm check:webkrnl-docs --workspace ../WebKrnl
 * ```
 *
 * `--keep` leaves the copy, to look at a problem. The exit code is 1 when a check fails. The
 * packages of other people come from npm.
 * @author MathAid
 */

import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { createModel } from '../packages/cli/src/index.ts';
import { start, startRegistry } from './test-registry.ts';
import { ROOT } from './workspace-packages.ts';

/** The tools that tsdocurator replaces, and the packages that only they need. */
const OLD_TOOLS: readonly string[] = [
  '@microsoft/api-documenter',
  '@microsoft/api-extractor',
  '@microsoft/tsdoc-config',
  'jsdoc',
  'typedoc',
];

/** The scripts of the three tools. */
const OLD_SCRIPTS: readonly string[] = ['docs:typedoc', 'docs:jsdoc', 'docs:tsdoc'];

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
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${text.slice(-1500)}`}`);
  if (!ok) {
    failures.push(name);
  }
}

/**
 * @summary The parts of a `package.json` that the script changes.
 */
interface IManifest {
  /** The scripts. */
  scripts: Record<string, string>;
  /** The packages for the work on the repository. */
  devDependencies: Record<string, string>;
}

/**
 * @summary Returns the config that `docs/WEBKRNL.md` gives, so the document and the check cannot differ.
 * @returns {string} The YAML.
 * @throws {Error} When the document has no such block.
 */
function configOfGuide(): string {
  const guide = readFileSync(join(ROOT, 'docs', 'WEBKRNL.md'), 'utf8');
  // The block is in a list, so each line has the indent of the list.
  const [, indent = '', block] =
    /^( *)```yaml\n( *# tsdocurator\.config\.yaml\n[\s\S]*?)^ *```/m.exec(guide) ?? [];
  if (block === undefined) {
    throw new Error('docs/WEBKRNL.md has no block that starts with "# tsdocurator.config.yaml".');
  }
  return block.replaceAll(new RegExp(`^${indent}`, 'gm'), '');
}

/**
 * @summary Changes the copy of WebKrnl as `docs/WEBKRNL.md` says.
 * @param {string} dir The copy.
 * @param {string} registry The address of the registry.
 * @returns {void}
 */
function changeCopy(dir: string, registry: string): void {
  const path = join(dir, 'package.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as IManifest;
  const without = (values: Record<string, string>, names: readonly string[]) =>
    Object.fromEntries(Object.entries(values).filter(([name]) => !names.includes(name)));
  const { version } = JSON.parse(
    readFileSync(join(ROOT, 'packages', 'cli', 'package.json'), 'utf8'),
  ) as {
    /** The version. */
    readonly version: string;
  };
  manifest.scripts = {
    ...without(manifest.scripts, OLD_SCRIPTS),
    'docs:site': 'tsdocurator build',
  };
  manifest.devDependencies = {
    ...without(manifest.devDependencies, OLD_TOOLS),
    '@tsdocurator/cli': version,
  };
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(dir, 'tsdocurator.config.yaml'), configOfGuide());
  const npmrc = join(dir, '.npmrc');
  const before = existsSync(npmrc) ? `${readFileSync(npmrc, 'utf8').trimEnd()}\n` : '';
  writeFileSync(npmrc, `${before}@tsdocurator:registry=${registry}\n`);
  // The packages are some seconds old, and pnpm waits one day by default.
  const workspace = join(dir, 'pnpm-workspace.yaml');
  writeFileSync(workspace, `${readFileSync(workspace, 'utf8')}\nminimumReleaseAge: 0\n`);
}

/**
 * @summary Reads the HTML and the data of a site.
 * @param {string} dir The folder.
 * @returns {Map<string, string>} The text of each file, by path with `/` separators.
 */
function readSite(dir: string): Map<string, string> {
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
 * @summary Finds the links of a site to a file that is not there.
 * @param {ReadonlyMap<string, string>} files The files of the site.
 * @returns {string[]} The links, as `page -> href`.
 */
function brokenLinks(files: ReadonlyMap<string, string>): string[] {
  return [...files].flatMap(([path, text]) =>
    path.endsWith('.html')
      ? [...text.matchAll(/ (?:href|src)="([^"#?]+)[^"]*"/g)].flatMap(([, href = '']) =>
          /^[a-z][a-z0-9+.-]*:/i.test(href) ||
          files.has(posix.join(posix.dirname(path), decodeURIComponent(href)))
            ? []
            : [`${path} -> ${href}`],
        )
      : [],
  );
}

/**
 * @summary Lists the names that the entry points of each package export and that have no tag `@internal`.
 * @param {string} dir The copy.
 * @returns {Promise<Map<string, readonly string[]>>} The names, by the import path of the entry point.
 */
async function exportsOf(dir: string): Promise<Map<string, readonly string[]>> {
  const model = await createModel(dir);
  const isInternal = (ref: string | undefined): boolean =>
    ref !== undefined &&
    model.symbols[ref]?.doc?.blocks.some((block) => block.canonicalName === 'internal') === true;
  return new Map(
    model.projects.flatMap((project) =>
      Object.values(project.tree?.modules ?? {})
        .filter((module) => module.kind === 'entry')
        .map(
          (module) =>
            [
              module.id,
              module.exports
                .filter((entry) => entry.target !== undefined && !isInternal(entry.target))
                .map((entry) => entry.name),
            ] as const,
        ),
    ),
  );
}

/**
 * @summary Checks the site that the copy made.
 * @param {string} dir The copy.
 * @returns {Promise<void>}
 */
async function checkSite(dir: string): Promise<void> {
  const files = readSite(join(dir, 'docs-site'));
  const versionFile = [...files.keys()].find((path) => path.endsWith('/data/version.json')) ?? '';
  const folder = versionFile.replace('/data/version.json', '');
  record(`docs:site makes a site (${files.size} files, version ${folder})`, files.size > 1000);
  record('no link of the site is broken', brokenLinks(files).length === 0, brokenLinks(files));

  const missing: string[] = [];
  let count = 0;
  for (const [module, names] of await exportsOf(dir)) {
    const page = files.get(`${folder}/en/api/${module}/index.html`) ?? '';
    for (const name of names) {
      count += 1;
      if (!page.includes(`<code>${name}</code>`)) {
        missing.push(`${module} ${name}`);
      }
    }
  }
  record(
    `the page of each entry point has every symbol that it exports (${count} names)`,
    count > 1000 && missing.length === 0,
    missing,
  );
  const search = files.get(`${folder}/data/search/en.js`) ?? '';
  record(
    'the search does not have the internal symbols',
    search !== '' && !/"(?:UnitRuntime|IRuntimeHost)"/.test(search),
  );
  const link = `https://github.com/tonyoruovo/WebKrnl/blob/`;
  const page = files.get(`${folder}/en/api/@webkrnl/core/Kernel.html`) ?? '';
  record('a page links to its line in the repository', page.includes(link), page.slice(0, 300));
}

/**
 * @summary Runs the check.
 * @returns {Promise<number>} The exit code.
 */
async function main(): Promise<number> {
  const { values } = parseArgs({
    options: { workspace: { type: 'string' }, keep: { type: 'boolean', default: false } },
  });
  if (values.workspace === undefined) {
    console.error('Usage: node scripts/check-webkrnl-docs.ts --workspace <WebKrnl> [--keep]');
    return 2;
  }
  const source = resolve(values.workspace);
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'tsdocurator-webkrnl-')));
  const registry = await startRegistry();
  try {
    const clone = await start('git', ['clone', '--quiet', '--no-hardlinks', source, dir], ROOT);
    record('git makes a copy of WebKrnl', clone.status === 0, clone.text);
    const published = await start(
      process.execPath,
      [join(ROOT, 'scripts', 'publish.ts'), '--registry', registry.url],
      ROOT,
    );
    record('the packages of tsdocurator build', published.status === 0, published.text);
    if (failures.length > 0) {
      return 1;
    }
    changeCopy(dir, registry.url);
    const install = await start(
      'pnpm',
      ['install', '--no-frozen-lockfile', '--ignore-scripts', '--prefer-offline'],
      dir,
    );
    record(
      'pnpm installs tsdocurator in place of the three tools',
      install.status === 0,
      install.text,
    );
    if (install.status !== 0) {
      return 1;
    }
    const began = Date.now();
    const built = await start('pnpm', ['docs:site'], dir);
    const seconds = Math.round((Date.now() - began) / 1000);
    record(`pnpm docs:site ends with no error (${seconds} s)`, built.status === 0, built.text);
    if (built.status === 0) {
      await checkSite(dir);
    }
  } finally {
    await registry.close();
    if (values.keep) {
      console.log(`The copy is in ${dir}.`);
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
