/**
 * @fileoverview
 * @summary The constants of the discovery of resources.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import { RESOURCE_TYPE, type TResourceType } from '@tsdocurator/core/model';

/**
 * @summary The layouts that front matter can name.
 * @type {readonly TResourceType[]}
 */
export const RESOURCE_TYPES: readonly TResourceType[] = Object.freeze<TResourceType[]>([
  RESOURCE_TYPE.DOCUMENT,
  RESOURCE_TYPE.ARCHITECTURE,
  RESOURCE_TYPE.PLAN,
  RESOURCE_TYPE.ROADMAP,
  RESOURCE_TYPE.MILESTONES,
  RESOURCE_TYPE.CONVENTIONS,
  RESOURCE_TYPE.TUTORIAL,
  RESOURCE_TYPE.CHANGELOG,
  RESOURCE_TYPE.GUIDE,
]);

/**
 * @summary The layout of a file with no `type` in its front matter, by its name in capitals.
 * @type {Readonly<Record<string, TResourceType>>}
 */
export const TYPE_BY_NAME: Readonly<Record<string, TResourceType>> = Object.freeze({
  /** `ARCHITECTURE.md`. */
  ARCHITECTURE: 'architecture',
  /** `PLAN.md`. */
  PLAN: 'plan',
  /** `ROADMAP.md`. */
  ROADMAP: 'roadmap',
  /** `MILESTONES.md`. */
  MILESTONES: 'milestones',
  /** `CONVENTIONS.md`. */
  CONVENTIONS: 'conventions',
  /** `TUTORIAL.md`. */
  TUTORIAL: 'tutorial',
  /** `CHANGELOG.md`. */
  CHANGELOG: 'changelog',
  /** `CHANGES.md`. */
  CHANGES: 'changelog',
  /** `HISTORY.md`. */
  HISTORY: 'changelog',
});

/**
 * @summary Files that are never copied, because they can hold secrets (R-06).
 * @type {readonly RegExp[]}
 */
export const SECRET_FILES: readonly RegExp[] = Object.freeze([
  /^\.env(\..*)?$/i,
  /\.(pem|key|p12|pfx|jks|keystore|kdbx)$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /^\.npmrc$/i,
  /^\.netrc$/i,
]);

/**
 * @summary Source files of JavaScript and TypeScript, which are pages of the site, not assets.
 * @type {RegExp}
 */
export const CODE_FILE = /\.[cm]?[jt]sx?$/i;

/**
 * @summary Folders that discovery never walks.
 * @type {readonly string[]}
 */
export const SKIPPED_FOLDERS: readonly string[] = Object.freeze(['node_modules', '.git']);
