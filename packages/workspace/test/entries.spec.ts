/**
 * @fileoverview
 * @summary Tests of `resolveEntryPoints`: conditions, output folders, wildcards, short forms and unmapped targets.
 * @author MathAid
 */

import type { IPackageManifest } from '@tsdocurator/core/model';
import { describe, expect, it } from 'vitest';

import { resolveEntryPoints } from '../src/index.ts';

/**
 * @summary The source files of the tests.
 * @type {readonly string[]}
 */
const FILES: readonly string[] = [
  'src/index.ts',
  'src/collections/index.ts',
  'src/utils/clamp.ts',
  'src/utils/range.ts',
  'src/cli.mts',
];

/**
 * @summary Returns the import path and the source file of each entry point.
 * @param {IPackageManifest} manifest The manifest.
 * @param {object} [layout] The folders of the config.
 * @returns {string[][]} Pairs of import path and file.
 */
function pairs(
  manifest: IPackageManifest,
  layout = { rootDir: 'src', outDir: 'dist' },
): string[][] {
  return resolveEntryPoints('@fx/a', manifest, FILES, layout).entries.map((entry) => [
    entry.importPath,
    entry.file,
  ]);
}

describe('resolveEntryPoints', () => {
  it('maps built targets back through outDir and rootDir', () => {
    expect(
      pairs({
        exports: {
          '.': { types: './dist/index.d.ts', import: './dist/index.js' },
          './collections': {
            node: './dist/collections/index.js',
            default: './dist/collections/index.js',
          },
          './cli': './dist/cli.mjs',
        },
      }),
    ).toEqual([
      ['@fx/a', 'src/index.ts'],
      ['@fx/a/collections', 'src/collections/index.ts'],
      ['@fx/a/cli', 'src/cli.mts'],
    ]);
  });

  it('prefers a development condition that points at the source', () => {
    const result = resolveEntryPoints(
      '@fx/a',
      { exports: { '.': { import: './lib/x.js', development: './src/index.ts' } } },
      FILES,
      {},
    );
    expect(result.entries[0]).toMatchObject({ file: 'src/index.ts', target: './src/index.ts' });
  });

  it('uses the shared folder of the files when rootDir is not set', () => {
    expect(
      pairs({ exports: './dist/index.js' }, { rootDir: undefined as never, outDir: 'dist' }),
    ).toEqual([['@fx/a', 'src/index.ts']]);
  });

  it('expands a wildcard subpath', () => {
    expect(
      pairs({
        exports: { './utils/*': { types: './dist/utils/*.d.ts', default: './dist/utils/*.js' } },
      }),
    ).toEqual([
      ['@fx/a/utils/clamp', 'src/utils/clamp.ts'],
      ['@fx/a/utils/range', 'src/utils/range.ts'],
    ]);
  });

  it('reads the short forms: a string, conditions with no subpath, and main or types', () => {
    expect(pairs({ exports: './dist/index.js' })).toEqual([['@fx/a', 'src/index.ts']]);
    expect(pairs({ exports: { import: './dist/index.js', require: './dist/index.cjs' } })).toEqual([
      ['@fx/a', 'src/index.ts'],
    ]);
    expect(pairs({ main: './dist/index.js', types: './dist/index.d.ts' })).toEqual([
      ['@fx/a', 'src/index.ts'],
    ]);
    expect(pairs({})).toEqual([]);
  });

  it('skips JSON subpaths, null targets and asset wildcards', () => {
    const result = resolveEntryPoints(
      '@fx/a',
      {
        exports: {
          './package.json': './package.json',
          './private': null,
          './fixtures/*': './fixtures/*',
        },
      },
      FILES,
      {},
    );
    expect(result.entries).toEqual([]);
    expect(result.diagnostics).toEqual([]);
  });

  it('reports a target that maps to no source file (R-55)', () => {
    const result = resolveEntryPoints('@fx/a', { exports: { './gone': './dist/gone.js' } }, FILES, {
      outDir: 'dist',
    });
    expect(result.entries).toEqual([]);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: 'unmapped-entry',
        message: expect.stringContaining('./dist/gone.js'),
      }),
    ]);
  });
});
