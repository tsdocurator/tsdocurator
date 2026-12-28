/**
 * @fileoverview
 * @summary The constants of the module tree.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The files that a module tree leaves out by default: tests.
 * @description
 * A `tsconfig.json` often includes the tests of a package, so their files are in the
 * program. They are not part of the documented API.
 * @type {readonly string[]}
 * @public
 */
export const DEFAULT_EXCLUDES: readonly string[] = Object.freeze([
  '**/test/**',
  '**/tests/**',
  '**/__tests__/**',
  '**/*.spec.*',
  '**/*.test.*',
]);

/**
 * @summary The default file names of barrels.
 * @type {readonly string[]}
 * @public
 */
export const DEFAULT_BARRELS: readonly string[] = Object.freeze([
  'index.ts',
  'index.tsx',
  'index.mts',
  'index.cts',
  'index.js',
  'index.jsx',
  'index.mjs',
  'index.cjs',
]);
