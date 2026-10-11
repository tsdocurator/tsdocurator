/**
 * @fileoverview
 * @summary The exit tests of milestones M4 and M5.1 for WebKrnl: the model validates, every unresolved link is a real broken link, and the site has no broken link.
 * @description
 * Set `WEBKRNL_DIR` to a WebKrnl checkout at the commit of the CI job `webkrnl`. The
 * test makes the linked model of WebKrnl with its own TypeScript and checks it against the
 * model schema. At that commit, WebKrnl has one broken link: `{@link idb.utils}` names a
 * file, not a symbol. The test fails when another link does not resolve. The site test
 * checks every link and anchor of the generated pages.
 * @author MathAid
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

import type { IDocModel } from '@altjsdoc/core/model';
import { generateSite } from '@altjsdoc/site';
import { describe, expect, it } from 'vitest';

import { createModel } from '../src/index.ts';
import { schemaErrors, siteProblems } from './helpers.ts';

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
  it('validates, and its only unresolved link is the known broken one', async () => {
    model = await createModel(WEBKRNL_DIR as string);
    expect(schemaErrors(JSON.parse(JSON.stringify(model)))).toEqual([]);
    expect(Object.keys(model.symbols).length).toBeGreaterThan(2000);
    expect(model.diagnostics.filter((entry) => entry.severity === 'error')).toEqual([]);
    const unresolved = model.diagnostics
      .filter((entry) => entry.code === 'unresolved-link' || entry.code === 'ambiguous-link')
      .map((entry) => `${entry.file}:${entry.line} ${entry.message}`);
    expect(unresolved).toEqual([
      'packages/storage/src/backends/idb/idb.backend.ts:96 The reference "idb.utils" does not resolve to a symbol, a module or a web address.',
    ]);
  }, 300_000);

  it('makes a site with no broken link or anchor', async () => {
    model ??= await createModel(WEBKRNL_DIR as string);
    const site = generateSite(model, { version: '0.0.0' });
    expect(site.plan.symbols.size).toBeGreaterThan(500);
    const problems = siteProblems(site.files);
    expect(problems.broken).toEqual([]);
  }, 300_000);

  it('keeps the search index in its budget, and finds a partial name in a few milliseconds', async () => {
    model ??= await createModel(WEBKRNL_DIR as string);
    const site = generateSite(model, { version: '0.0.0' });
    const script = site.files.get('0.0.0/data/search/en.js') ?? '';
    // R-20: the index is one file that every search loads; 200 KB keeps it light on phones.
    expect(script.length).toBeLessThan(200_000);
    const sandbox: Record<string, unknown> = {};
    runInNewContext(`${site.files.get('assets/js/search-core.js') ?? ''}\n${script}`, {
      globalThis: sandbox,
    });
    const engine = sandbox['AJDSearch'] as {
      /** Finds the entries that match a query. */
      readonly query: (
        index: unknown,
        text: string,
      ) => ReadonlyArray<{ /** The name. */ readonly name: string }>;
    };
    const index = (
      sandbox['__AJD__'] as {
        /** The search index. */ readonly search: {
          /** The rows. */ readonly entries: ReadonlyArray<readonly [string]>;
        };
      }
    ).search;
    expect(engine.query(index, 'queue')[0]?.name).toBe('Queue');
    // Every fifth name, cut to its middle part: a partial name, as a reader types it.
    const queries = index.entries
      .filter((_, position) => position % 5 === 0)
      .map((entry) => entry[0].slice(1, Math.max(3, Math.ceil(entry[0].length / 2))));
    const started = performance.now();
    for (const query of queries) {
      expect(engine.query(index, query).length, query).toBeGreaterThan(0);
    }
    const average = (performance.now() - started) / queries.length;
    // The exit budget is 50 ms on a mid-range phone (scripts/check-site.ts measures it in
    // Chrome with a slowed CPU). A desktop Node.js must be far below it.
    expect(average).toBeLessThan(10);
  }, 300_000);
});
