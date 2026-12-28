/**
 * @fileoverview
 * @summary The constants of the workspace of the model.
 * @description
 * Each list is frozen. Its type in the types file comes from it, so there is one list for each kind of value.
 * @author MathAid
 */

/**
 * @summary The roles of a project in the workspace, by name.
 * @description
 * The type {@linkcode TProjectRole} is a value of this list.
 *
 * @example
 * Skip the projects with no documentation
 * ```ts
 * projects.filter(({ role }) => role !== PROJECT_ROLE.IGNORED);
 * ```
 * @public
 */
export const PROJECT_ROLE = Object.freeze({
  /** Documented by its public API. */
  LIBRARY: 'library',
  /** Documented by its source folders. */
  APPLICATION: 'application',
  /** Like an application. */
  TOOL: 'tool',
  /** Not documented. */
  IGNORED: 'ignored',
} as const);

/**
 * @summary The kinds of a module record, by name.
 * @description
 * The type {@linkcode TModuleKind} is a value of this list.
 *
 * @example
 * List the public entry points
 * ```ts
 * tree.modules.filter(({ kind }) => kind === MODULE_KIND.ENTRY).map(({ name }) => name);
 * ```
 * @public
 */
export const MODULE_KIND = Object.freeze({
  /** A public entry point of `exports`. */
  ENTRY: 'entry',
  /** A file that re-exports other files. */
  BARREL: 'barrel',
  /** Any other source file. */
  FILE: 'file',
  /** A folder with no barrel. */
  DIRECTORY: 'directory',
} as const);
