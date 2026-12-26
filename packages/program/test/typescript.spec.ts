/**
 * @fileoverview
 * @summary Tests of `loadTypeScript`: the project's own TypeScript, a named TypeScript, TypeScript 7 and a missing TypeScript.
 * @author MathAid
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { TypeScriptLoadError, loadTypeScript } from '../src/index.ts';
import { PACKAGE_DIR } from './helpers.ts';

describe('loadTypeScript', () => {
  it('loads TypeScript 6 and TypeScript 5.8 with the compiler API', () => {
    const six = loadTypeScript({ from: PACKAGE_DIR });
    const five = loadTypeScript({ from: PACKAGE_DIR, typescript: 'typescript-5.8' });
    expect(six.version).toMatch(/^6\./);
    expect(five.version).toBe('5.8.3');
    expect(typeof six.ts.createProgram).toBe('function');
    expect(typeof five.ts.createProgram).toBe('function');
  });

  it('loads each file once', () => {
    expect(loadTypeScript({ from: PACKAGE_DIR })).toBe(loadTypeScript({ from: PACKAGE_DIR }));
  });

  it('refuses TypeScript 7, which has no compiler API (R-53)', () => {
    try {
      loadTypeScript({ from: PACKAGE_DIR, typescript: '@typescript/native' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(TypeScriptLoadError);
      expect(error).toMatchObject({ code: 'no-compiler-api', version: '7.0.2' });
      expect((error as Error).message).toContain('@typescript/typescript6');
    }
  });

  it('reports a folder with no TypeScript', () => {
    const empty = mkdtempSync(join(tmpdir(), 'tsdocurator-no-ts-'));
    try {
      expect(() =>
        loadTypeScript({ from: empty, typescript: 'typescript-that-does-not-exist' }),
      ).toThrow(expect.objectContaining({ code: 'not-found' }));
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});
