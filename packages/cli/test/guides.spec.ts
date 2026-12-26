/**
 * @fileoverview
 * @summary Tests of the guides: every package has its README and its `getting-started.md`, their code gives the output that they show, and `howto.md` uses commands and links that exist.
 * @description
 * The guides mark their parts as an example file does:
 *
 * ```text
 *   ts file=start.ts     a script. The test runs it in the folder of the package.
 *   json file=...        a file of the small library in the guide of the CLI
 *   bash                 a command. The test runs `pnpm tsdocurator ...` of the guide of the CLI.
 *   text output          what the script or the command before it prints
 * ```
 * @author MathAid
 */

import { spawnSync } from 'node:child_process';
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
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderMarkdown } from '@tsdocurator/resources';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { run } from '../src/index.ts';
import { capture } from './helpers.ts';

/** The root of the repository. */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** The names of the packages. */
const PACKAGES = readdirSync(join(ROOT, 'packages'));

/** The guides, relative to the root. */
const GUIDES = [
  'howto.md',
  'README.md',
  ...PACKAGES.flatMap((name) => [
    `packages/${name}/README.md`,
    `packages/${name}/getting-started.md`,
  ]),
];

/**
 * @summary A code block of a guide.
 */
interface IBlock {
  /** The words after the fence, for example `ts file=start.ts`. */
  readonly info: string;
  /** The code. */
  readonly code: string;
}

/**
 * @summary Returns the code blocks of a document. A block in a list has spaces before its fence.
 * @param {string} path The path of the document, relative to the root.
 * @returns {IBlock[]} The blocks.
 */
function blocksOf(path: string): IBlock[] {
  const text = readFileSync(join(ROOT, path), 'utf8');
  return [...text.matchAll(/^( *)(`{3,})([^\n`]*)\n([\s\S]*?)^\1\2$/gm)].map((match) => ({
    info: match[3] as string,
    code: match[4] as string,
  }));
}

/**
 * @summary Removes the spaces at the end of each line, and the empty lines at the end.
 * @param {string} text The text.
 * @returns {string} The text.
 */
function clean(text: string): string {
  return text.replace(/[ \t\r]+$/gm, '').trimEnd();
}

/** A folder for the files of the tests. */
let folder: string;

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'tsdocurator-guides-'));
});

afterAll(() => {
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe('the guides', () => {
  it('are there for every package', () => {
    expect(GUIDES.filter((path) => !existsSync(join(ROOT, path)))).toEqual([]);
  });

  it('are in the published files of every package', () => {
    for (const name of PACKAGES) {
      const manifest = JSON.parse(
        readFileSync(join(ROOT, 'packages', name, 'package.json'), 'utf8'),
      ) as {
        /** The files that npm publishes. */
        readonly files: readonly string[];
      };
      expect(manifest.files, name).toContain('getting-started.md');
    }
  });

  it.each(GUIDES)('%s links to files and headings that exist', (path) => {
    const problems: string[] = [];
    renderMarkdown(readFileSync(join(ROOT, path), 'utf8'), {
      href: (href) => {
        if (!/^[a-z][a-z0-9+.-]*:/i.test(href)) {
          const [file = '', heading] = href.split('#');
          const target = file === '' ? join(ROOT, path) : resolve(ROOT, dirname(path), file);
          if (!existsSync(target)) {
            problems.push(href);
          } else if (heading !== undefined) {
            const { headings } = renderMarkdown(readFileSync(target, 'utf8'));
            if (!headings.some(({ id }) => id === decodeURIComponent(heading))) {
              problems.push(href);
            }
          }
        }
        return undefined;
      },
    });
    expect(problems).toEqual([]);
  });

  it('use only options that the command has', async () => {
    const help = capture();
    await run(['--help'], help);
    const known = new Set(help.out().match(/--[a-z][a-z-]*/g));
    const commands = GUIDES.flatMap((path) =>
      [...readFileSync(join(ROOT, path), 'utf8').matchAll(/pnpm tsdocurator ([^\n`|]*)/g)].map(
        (match) => match[1] as string,
      ),
    );
    expect(commands.length).toBeGreaterThan(15);
    for (const command of commands) {
      for (const option of command.match(/--[a-z][a-z-]*/g) ?? []) {
        expect(known, command).toContain(option);
      }
    }
  });
});

describe('the script of a guide', () => {
  const scripts = PACKAGES.filter((name) => name !== 'cli');

  // Bun and Deno have no option for TypeScript from the standard input.
  it.skipIf('bun' in process.versions || 'deno' in process.versions).each(scripts)(
    'of %s prints what the guide shows',
    async (name) => {
      const blocks = blocksOf(`packages/${name}/getting-started.md`);
      const script = blocks.find(({ info }) => info === 'ts file=start.ts');
      const output = blocks.find(({ info }) => info === 'text output');
      expect(script).toBeDefined();
      const model = join(folder, 'model.json');
      if (name === 'site') {
        const { code } = blocks.find((block) => block.code.includes(' json ')) as IBlock;
        const args = code.trim().split(' ').slice(2);
        args[args.length - 1] = model;
        await run(
          args.map((arg) => (arg.startsWith('fixtures/') ? join(ROOT, arg) : arg)),
          capture(),
        );
      }
      const result = spawnSync(
        process.execPath,
        ['--input-type=module-typescript', '-', model, join(folder, 'site')],
        {
          cwd: join(ROOT, 'packages', name),
          input: script?.code ?? '',
          encoding: 'utf8',
          timeout: 60_000,
        },
      );
      expect(result.stderr).toBe('');
      expect(clean(result.stdout)).toBe(clean(output?.code ?? ''));
    },
    60_000,
  );
});

describe('the guide of the CLI', () => {
  it('gives the output that it shows', async () => {
    const library = join(folder, 'my-lib');
    const blocks = blocksOf('packages/cli/getting-started.md');
    for (const { info, code } of blocks) {
      const file = /file=(\S+)/.exec(info)?.[1];
      if (file !== undefined) {
        mkdirSync(dirname(join(library, file)), { recursive: true });
        writeFileSync(join(library, file), code);
      }
    }
    const ran: string[] = [];
    for (const [index, { info, code }] of blocks.entries()) {
      const [, , ...args] = code.trim().split(' ');
      if (info !== 'bash' || args[0] === 'serve') {
        continue;
      }
      ran.push(args[0] as string);
      const output = capture();
      const exit = await run(
        [...args.map((arg) => arg.replace('../my-lib', library)), '--workers', '0'],
        output,
      );
      expect(exit, code).toBe(0);
      const shown = blocks[index + 1];
      if (shown?.info === 'text output') {
        const lines = clean(output.out() + output.err()).split('\n');
        expect(lines.sort()).toEqual(clean(shown.code).split('\n').sort());
      }
    }
    expect(ran).toEqual(['doctor', 'lint', 'build']);
    expect(existsSync(join(library, 'docs-out', '1.0.0', 'en', 'index.html'))).toBe(true);
  }, 60_000);
});
