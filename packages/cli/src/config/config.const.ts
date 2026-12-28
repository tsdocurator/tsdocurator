/**
 * @fileoverview
 * @summary The constants of the config.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The names of a config file, in the order the loader looks for them.
 * @type {readonly string[]}
 * @public
 */
export const CONFIG_FILES: readonly string[] = Object.freeze([
  'tsdocurator.config.ts',
  'tsdocurator.config.mts',
  'tsdocurator.config.mjs',
  'tsdocurator.config.js',
  'tsdocurator.config.json',
  'tsdocurator.config.yaml',
  'tsdocurator.config.yml',
]);
