/**
 * @fileoverview
 * @summary Runs every runnable example of WebKrnl on the reference server, and compares the output with the one that the authors wrote.
 * @description
 * The test needs a checkout of WebKrnl with its packages installed. Set `WEBKRNL_DIR` to its
 * folder. Without the variable, the test is skipped.
 *
 * ```text
 *   runtime "any"       node: the output must match     web: the module must compile
 *   runtime "browser"                                   web: the module must compile
 * ```
 * @author MathAid
 */

import { discoverExamples } from '@tsdocurator/resources';
import { discoverWorkspace } from '@tsdocurator/workspace';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { serveRunner, type IRunningRunner } from '../src/index.ts';
import { connect } from './helpers.ts';

/** The checkout of WebKrnl. */
const root = process.env['WEBKRNL_DIR'];

/** The number of examples at the same time. */
const JOBS = 4;

/**
 * @summary Removes the differences between two outputs that do not matter: line ends and the space at the end of a line.
 * @param {string} text The output.
 * @returns {string} The text.
 */
function normal(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .trim();
}

describe.skipIf(root === undefined)('the examples of WebKrnl', () => {
  /** The server. */
  let runner: IRunningRunner;

  beforeAll(async () => {
    runner = await serveRunner({ port: 0, workspace: root ?? '', maxRuns: JOBS });
  });

  afterAll(async () => {
    await runner.close();
  });

  it('print what their authors wrote, and compile for the page', async () => {
    const workspace = discoverWorkspace(root ?? '');
    const { files } = discoverExamples(workspace.root, { projects: workspace.projects });
    const examples = files
      .flatMap((file) => file.examples)
      .filter((example) => example.runtime !== 'none');
    expect(examples.length).toBeGreaterThan(130);
    const problems: string[] = [];
    let next = 0;
    let ran = 0;
    await Promise.all(
      Array.from({ length: JOBS }, async () => {
        const client = await connect(runner.url);
        for (let example = examples[next++]; example !== undefined; example = examples[next++]) {
          const source = Object.fromEntries(example.files.map((file) => [file.name, file.code]));
          const page = await client.run(source, { runtime: 'web' });
          if (page.module === undefined) {
            problems.push(`${example.id} (web): ${JSON.stringify(page.error)}`);
          }
          if (example.runtime === 'any') {
            const { stdout, stderr, exit } = await client.run(source);
            ran += 1;
            if (exit?.code !== 0 || normal(stdout) !== normal(example.output ?? '')) {
              problems.push(`${example.id} (node): ${stdout}\n${stderr}`);
            }
          }
        }
        client.close();
      }),
    );
    expect(problems).toEqual([]);
    expect(ran).toBeGreaterThan(115);
  }, 120_000);
});
