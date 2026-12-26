/**
 * @fileoverview
 * @summary The exit tests of milestones M4, M5.1, M6 and M8.2 for WebKrnl: the model validates, every unresolved link is a real broken link, the site has no broken link, the search is fast, and every example is on a page.
 * @description
 * Set `WEBKRNL_DIR` to a WebKrnl checkout at the commit of the CI job `webkrnl`, which is the
 * commit of the canary release that altjsdoc uses (A-36). The test makes the linked model of
 * WebKrnl with its own TypeScript and checks it against the model schema.
 *
 * At that commit, the comments of WebKrnl have nine references that name no symbol: four
 * name a type parameter (`{@linkcode K}`), and five have the name of a type before its
 * rename. The test fails when another reference does not resolve.
 * @author MathAid
 */

import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { IDocModel } from '@altjsdoc/core/model';
import { generateSite } from '@altjsdoc/site';
import { describe, expect, it } from 'vitest';

import { createModel } from '../src/index.ts';
import { loadSearch, schemaErrors, siteProblems } from './helpers.ts';

/**
 * @summary The folder of the WebKrnl checkout, from the `WEBKRNL_DIR` variable.
 * @type {string | undefined}
 */
const WEBKRNL_DIR = process.env['WEBKRNL_DIR'];

/**
 * @summary `true` when the checkout is there with its dependencies.
 * @type {boolean}
 */
const READY =
  WEBKRNL_DIR !== undefined && existsSync(join(WEBKRNL_DIR, 'node_modules', 'typescript'));

/**
 * @summary The linked model of WebKrnl, made by the first test.
 * @type {IDocModel | undefined}
 */
let model: IDocModel | undefined;

describe.skipIf(!READY)('the WebKrnl model (WEBKRNL_DIR)', () => {
  it('validates, and its only unresolved links are the known broken ones', async () => {
    model = await createModel(WEBKRNL_DIR as string);
    expect(schemaErrors(JSON.parse(JSON.stringify(model)))).toEqual([]);
    expect(Object.keys(model.symbols).length).toBeGreaterThan(2000);
    expect(model.diagnostics.filter((entry) => entry.severity === 'error')).toEqual([]);
    const unresolved = model.diagnostics
      .filter((entry) => entry.code === 'unresolved-link' || entry.code === 'ambiguous-link')
      .map((entry) => `${entry.file}:${entry.line} ${/"([^"]+)"/.exec(entry.message)?.[1]}`);
    expect(unresolved.sort()).toEqual([
      'packages/core/src/scope/scope.const.ts:8 Scope',
      'packages/core/src/scope/scope.schema.ts:175 PacketEnvelope',
      'packages/core/src/scope/scope.types.ts:237 PacketEnvelope',
      'packages/core/src/shared/shared.utils.ts:337 K',
      'packages/core/src/shared/shared.utils.ts:337 T',
      'packages/core/src/shared/shared.utils.ts:368 K',
      'packages/core/src/shared/shared.utils.ts:368 T',
      'packages/core/src/state/state.error.ts:7 StateCell.update',
      'packages/core/src/transport/transport.ts:5 Transport',
    ]);
  }, 300_000);

  it('makes a site with no broken link or anchor', async () => {
    model ??= await createModel(WEBKRNL_DIR as string);
    const site = generateSite(model, { version: '0.0.0' });
    expect(site.plan.symbols.size).toBeGreaterThan(500);
    const problems = siteProblems(site.files, site.copies);
    expect(problems.broken).toEqual([]);
  }, 300_000);

  it('keeps the search index in its budget, and finds a partial name in a few milliseconds', async () => {
    model ??= await createModel(WEBKRNL_DIR as string);
    const site = generateSite(model, { version: '0.0.0' });
    const script = site.files.get('0.0.0/data/search/en.js') ?? '';
    // R-20: the index is one file that every search loads; 200 KB keeps it light on phones.
    expect(script.length).toBeLessThan(200_000);
    const { index, query: find } = loadSearch(site, '0.0.0/data/search/en.js');
    expect(find('createqueue')[0]?.name).toBe('createQueue');
    // Every fifth name, cut to its middle part: a partial name, as a reader types it.
    const queries = index.entries
      .filter((_, position) => position % 5 === 0)
      .map((entry) => entry[0].slice(1, Math.max(3, Math.ceil(entry[0].length / 2))))
      // A name of one letter has no middle part.
      .filter((query) => query.trim() !== '');
    const started = performance.now();
    for (const query of queries) {
      expect(find(query).length, query).toBeGreaterThan(0);
    }
    const average = (performance.now() - started) / queries.length;
    // The exit budget is 50 ms on a mid-range phone (scripts/check-site.ts measures it in
    // Chrome with a slowed CPU). A desktop Node.js must be far below it.
    expect(average).toBeLessThan(10);
  }, 300_000);

  it('shows every example of every EXAMPLES.md one time, with its code', async () => {
    model ??= await createModel(WEBKRNL_DIR as string);
    const site = generateSite(model, { version: '0.0.0' });
    // The markers of the files, read with no help of the parser.
    const ids = globSync('packages/*/src/**/EXAMPLES.md', { cwd: WEBKRNL_DIR as string }).flatMap(
      (path) =>
        [
          ...readFileSync(join(WEBKRNL_DIR as string, path), 'utf8').matchAll(
            /^<!-- example id="([^"]+)"/gm,
          ),
        ].map((match) => match[1] as string),
    );
    expect(ids.length).toBeGreaterThan(100);
    const shown = [...site.files]
      .filter(([path]) => path.endsWith('.html'))
      .flatMap(([, html]) =>
        [...html.matchAll(/ajd-example-item" id="example-([^"]+)"/g)].map((match) => match[1]),
      );
    expect(shown.sort()).toEqual(ids.map((id) => id.replace(/[^\w]+/g, '-').toLowerCase()).sort());
    const examples = (model.examples ?? []).flatMap((file) => file.examples);
    expect(examples.filter((example) => example.files[0]?.name !== 'main.ts')).toEqual([]);
    expect(
      model.diagnostics.filter(
        (entry) => entry.source === 'example' && entry.code !== 'broken-link',
      ),
    ).toEqual([]);
  }, 300_000);
});
