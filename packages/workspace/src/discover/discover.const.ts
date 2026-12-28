/**
 * @fileoverview
 * @summary The constants of the discovery of projects.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { TProjectRole } from '@tsdocurator/core/model';

/**
 * @summary The first folder names that give a role by convention (section 6.2 of the architecture).
 * @type {Readonly<Record<string, TProjectRole>>}
 */
export const FOLDER_ROLES: Readonly<Record<string, TProjectRole>> = Object.freeze({
  /** Applications. */
  apps: 'application',
  /** Applications. */
  app: 'application',
  /** Libraries. */
  packages: 'library',
  /** Libraries. */
  modules: 'library',
  /** Libraries. */
  libs: 'library',
  /** Not documented. */
  e2e: 'ignored',
  /** Not documented. */
  fixtures: 'ignored',
  /** Not documented. */
  examples: 'ignored',
});

/**
 * @summary The config file names, in the order that discovery tries them.
 * @type {readonly string[]}
 */
export const CONFIG_NAMES: readonly string[] = Object.freeze(['tsconfig.json', 'jsconfig.json']);
