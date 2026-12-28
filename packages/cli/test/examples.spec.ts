/**
 * @fileoverview
 * @summary Tests of the example files: the code of each `EXAMPLES.md` in the packages prints what the file shows.
 * @description
 * The test reads the files with `parseExamples`, as a build does, and runs each example in the
 * folder of its package:
 *
 * ```text
 *   packages/<name>/src/<module>/EXAMPLES.md
 *     ts file=main.ts  --> node, in packages/<name> --> the text that it prints
 *     text output      ------------------------------> must be the same text
 * ```
 *
 * The check of the structure (`pnpm check:structure`) finds a public module with no file.
 * @author MathAid
 */

import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseExamples } from '@tsdocurator/resources';
import { describe, expect, it } from 'vitest';

/** The root of the repository. */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** The example files, relative to the root, with `/` separators. */
const FILES = readdirSync(join(ROOT, 'packages'))
  .flatMap((name) =>
    readdirSync(join(ROOT, 'packages', name, 'src'), { recursive: true, encoding: 'utf8' }).map(
      (path) => join('packages', name, 'src', path),
    ),
  )
  .filter((path) => basename(path) === 'EXAMPLES.md')
  .map((path) => path.split(sep).join('/'));

/** The examples of all files. */
const EXAMPLES = FILES.flatMap((path) => {
  const { examples, problems } = parseExamples(readFileSync(join(ROOT, path), 'utf8'));
  const folder = path.split('/').slice(0, 2).join('/');
  return examples.map((example) => ({ path, folder, problems, ...example }));
});

/**
 * @summary Removes the spaces at the end of each line, and the empty lines at the end.
 * @param {string} text The text.
 * @returns {string} The text.
 */
function clean(text: string): string {
  return text.replace(/[ \t\r]+$/gm, '').trimEnd();
}

/**
 * @summary Runs a script, and returns all that it prints.
 * @param {string} code The code of the script.
 * @param {string} cwd The folder that the script starts in.
 * @returns {Promise<string>} The text of the standard output, then the text of the error output.
 */
async function runScript(code: string, cwd: string): Promise<string> {
  // Loaded here, because Bun and Deno do not have the function.
  const { stripTypeScriptTypes } = await import('node:module');
  // No option of Node.js: a worker of the script gets the same options, and `--input-type` is
  // not correct for the file of a worker. So the types go away here.
  const child = spawn(process.execPath, ['-'], { cwd, timeout: 60_000 });
  const out: Buffer[] = [];
  const err: Buffer[] = [];
  child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
  child.stderr.on('data', (chunk: Buffer) => err.push(chunk));
  child.stdin.end(stripTypeScriptTypes(code));
  await new Promise((resolve) => child.on('close', resolve));
  return Buffer.concat([...out, ...err]).toString('utf8');
}

describe('the example files', () => {
  it('have the format that tsdocurator reads', () => {
    expect(EXAMPLES.length).toBeGreaterThan(20);
    expect(EXAMPLES.filter((example) => example.problems.length > 0)).toEqual([]);
    expect(FILES.filter((path) => !EXAMPLES.some((example) => example.path === path))).toEqual([]);
  });

  it('have an id of their package, and no id two times', () => {
    const ids = EXAMPLES.map((example) => example.id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    const wrong = EXAMPLES.filter(({ id, folder }) => !id.startsWith(`${basename(folder)}/`));
    expect(wrong.map(({ id }) => id)).toEqual([]);
  });

  it('import only packages, as the code of a user does', () => {
    const relativeImports = EXAMPLES.filter(({ files }) =>
      files.some(({ code }) => /from '\.{1,2}\//.test(code)),
    );
    expect(relativeImports.map(({ id }) => id)).toEqual([]);
  });
});

// Bun and Deno do not have the function that removes the types.
describe.skipIf('bun' in process.versions || 'deno' in process.versions)('the example', () => {
  it.concurrent.each(EXAMPLES)(
    '$id prints what its file shows',
    async ({ files, folder, output, path }) => {
      const shown = clean(output ?? '');
      const printed = clean(await runScript(files[0]?.code ?? '', join(ROOT, folder)));
      expect(printed, relative(dirname(ROOT), join(ROOT, path))).toBe(shown);
    },
    60_000,
  );
});
