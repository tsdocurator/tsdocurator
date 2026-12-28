/**
 * @fileoverview
 * @summary The packages that obey the layout rules of the project skill `tsdocurator-conventions`.
 * @description
 * Two checks read the list, so they always agree:
 *
 * ```text
 *   moved-packages.ts --> check-structure.ts   the files, the exports and the imports
 *                     --> eslint.config.js     a global with an effect outside *.io.ts
 * ```
 * @author MathAid
 */

/**
 * @summary The packages that obey the layout rules, by folder. The list only grows.
 * @type {readonly string[]}
 */
export const MOVED_PACKAGES: readonly string[] = Object.freeze([
  'app',
  'cli',
  'core',
  'program',
  'protected',
  'resources',
  'runner',
  'runner-protocol',
  'theme',
  'workspace',
]);
