/**
 * @fileoverview
 * @summary The constants of the package managers.
 * @description
 * The list is frozen. A workspace plugin can use other names, so the type of a manager is `string`.
 * @author MathAid
 */

/**
 * @summary The name of the file that describes a package.
 * @type {string}
 */
export const MANIFEST = 'package.json';

/**
 * @summary The package managers that the discovery finds itself, by name.
 */
export const MANAGER = Object.freeze({
  /** pnpm, with `pnpm-workspace.yaml`. */
  PNPM: 'pnpm',
  /** npm. */
  NPM: 'npm',
  /** Bun. */
  BUN: 'bun',
  /** Yarn 1. */
  YARN_CLASSIC: 'yarn-classic',
  /** Yarn 2 or later. */
  YARN_BERRY: 'yarn-berry',
  /** No manager: the project references of the root `tsconfig.json`. */
  TYPESCRIPT: 'typescript',
  /** One package with no workspace. */
  NONE: 'none',
} as const);
