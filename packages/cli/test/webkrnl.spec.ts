/**
 * @fileoverview
 * @summary The exit test of milestone M4 for WebKrnl: the model validates, and every unresolved link is a real broken link.
 * @description
 * Set `WEBKRNL_DIR` to a WebKrnl checkout at the commit of the CI job `webkrnl`. The
 * test makes the linked model of WebKrnl with its own TypeScript and checks it against the
 * model schema. At that commit, WebKrnl has one broken link: `{@link idb.utils}` names a
 * file, not a symbol. The test fails when another link does not resolve.
 * @author MathAid
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createModel } from '../src/index.ts';
import { schemaErrors } from './helpers.ts';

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

describe.skipIf(!READY)('the WebKrnl model (WEBKRNL_DIR)', () => {
  it('validates, and its only unresolved link is the known broken one', async () => {
    const model = await createModel(WEBKRNL_DIR as string);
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
});
