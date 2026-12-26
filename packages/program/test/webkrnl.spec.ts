/**
 * @fileoverview
 * @summary The WebKrnl part of the M2 exit test: extract the WebKrnl monorepo with its own TypeScript.
 * @description
 * Set `WEBKRNL_DIR` to the folder of a WebKrnl checkout with its dependencies installed.
 * The test extracts the root `tsconfig.json` of WebKrnl with the TypeScript that WebKrnl
 * installs, and checks that the project is clean and that its main symbols are there.
 * When `WEBKRNL_DIR` is not set, the test is skipped and says so.
 * @author MathAid
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { extractProject } from '../src/index.ts';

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

describe.skipIf(!READY)('the WebKrnl monorepo (WEBKRNL_DIR)', () => {
  it('extracts with its own TypeScript and has its main symbols', () => {
    const result = extractProject({ config: join(WEBKRNL_DIR as string, 'tsconfig.json') });
    expect(result.diagnostics).toEqual([]);
    expect(result.status).toBe('documented');
    expect(result.typescriptVersion).toMatch(/^6\./);
    const symbols = Object.values(result.symbols);
    expect(symbols.length).toBeGreaterThan(1000);
    expect(result.modules.length).toBeGreaterThan(100);
    const ids = new Set(Object.keys(result.symbols));
    for (const id of [
      'packages/core/src/shared/shared.utils.ts:computeBackoff',
      'packages/branding/src/design-system/theme/theme.ts:renderThemeScript',
      'packages/branding/src/design-system/design-system.types.ts:IAppearancePreferences',
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
    // Every comment problem is a warning: WebKrnl has no comment that the parser cannot read.
    expect(result.docProblems.filter((problem) => problem.diagnostic.severity === 'error')).toEqual(
      [],
    );
  }, 300_000);
});
