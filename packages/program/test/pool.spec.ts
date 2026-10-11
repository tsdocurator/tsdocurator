/**
 * @fileoverview
 * @summary Tests of `extractProjects` and `runDoctor` on the pnpm fixture.
 * @author MathAid
 */

import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { extractProjects, runDoctor, type IProjectRequest } from '../src/index.ts';
import { PACKAGE_DIR, installedFixture, type IInstalledFixture } from './helpers.ts';

/**
 * @summary The installed copy of the pnpm fixture.
 * @type {IInstalledFixture}
 */
let fixture: IInstalledFixture;

/**
 * @summary Three projects: a library, a project with a compile error, and a library with no barrels.
 * @type {IProjectRequest[]}
 */
let requests: IProjectRequest[];

beforeAll(() => {
  fixture = installedFixture('pnpm-workspace');
  requests = ['packages/lib-barrels', 'packages/lib-broken', 'packages/lib-flat'].map(
    (project) => ({
      config: join(fixture.dir, project, 'tsconfig.json'),
      typescriptFrom: PACKAGE_DIR,
    }),
  );
}, 120_000);

afterAll(() => fixture?.remove());

describe('extractProjects', () => {
  it('extracts in worker threads, keeps the order, and continues after a failed project', async () => {
    const results = await extractProjects(requests, { workers: 2 });
    expect(results.map((result) => [result.project, result.status])).toEqual([
      [requests[0]?.config, 'documented'],
      [requests[1]?.config, 'failed'],
      [requests[2]?.config, 'documented'],
    ]);
  }, 120_000);

  it('gives the same results in the current thread', async () => {
    const inThread = await extractProjects(requests, { workers: 0 });
    const inWorkers = await extractProjects(requests, { workers: 3 });
    expect(inWorkers).toEqual(inThread);
  }, 120_000);
});

describe('runDoctor', () => {
  it('reports ready projects, compile errors and TypeScript 7 only', () => {
    const findings = runDoctor([
      ...requests,
      {
        config: requests[0]?.config ?? '',
        typescript: '@typescript/native',
        typescriptFrom: PACKAGE_DIR,
      },
    ]);
    expect(findings.map((finding) => finding.code)).toEqual([
      'ok',
      'compile-errors',
      'ok',
      'no-compiler-api',
    ]);
    expect(findings[0]?.message).toMatch(/^Ready: TypeScript 6\./);
    expect(findings[1]?.message).toContain('src/index.ts:4:9 TS2322');
  });
});
