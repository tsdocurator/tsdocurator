/**
 * @fileoverview
 * @summary The constants of the entry points.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The conditions in the order that the mapping tries them, before the other conditions.
 * @description
 * `development` and `source` come first, because they usually name the source file
 * itself. The other conditions name built files that the mapping turns back into source.
 * @type {readonly string[]}
 * @public
 */
export const DEFAULT_CONDITIONS: readonly string[] = Object.freeze([
  'development',
  'source',
  'types',
  'import',
  'module',
  'node',
  'default',
  'require',
  'browser',
]);

/**
 * @summary The extensions of source files, in the order that the mapping tries them.
 * @type {readonly string[]}
 */
export const SOURCE_EXTENSIONS: readonly string[] = Object.freeze([
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
]);
