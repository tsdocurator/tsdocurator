/**
 * @fileoverview
 * @summary The constants of the linked model.
 * @description
 * Each list is frozen. Its type in the types file comes from it, so there is one list for each kind of value.
 * @author MathAid
 */

/**
 * @summary The parts of the build that report a problem, by name.
 * @description
 * The type {@linkcode TDiagnosticSource} is a value of this list.
 *
 * @example
 * Count the problems of the links
 * ```ts
 * model.diagnostics.filter(({ source }) => source === DIAGNOSTIC_SOURCE.LINK).length;
 * ```
 * @public
 */
export const DIAGNOSTIC_SOURCE = Object.freeze({
  /** A compile error. */
  PROGRAM: 'program',
  /** The comment parser. */
  DOC: 'doc',
  /** The discovery of the workspace and the module trees. */
  WORKSPACE: 'workspace',
  /** The linker. */
  LINK: 'link',
  /** The lint rules. */
  LINT: 'lint',
  /** The resources and their links. */
  RESOURCE: 'resource',
  /** The example files, their format and their links. */
  EXAMPLE: 'example',
} as const);

/**
 * @summary The results of a project in the model, by name.
 * @description
 * The type {@linkcode TProjectStatus} is a value of this list.
 *
 * @example
 * Use only the projects that have documentation
 * ```ts
 * model.projects.filter(({ status }) => status === PROJECT_STATUS.DOCUMENTED);
 * ```
 * @public
 */
export const PROJECT_STATUS = Object.freeze({
  /** The model has the symbols of the project. */
  DOCUMENTED: 'documented',
  /** The project has compile errors, so the model has no symbols of it. */
  FAILED: 'failed',
  /** The role of the project is `ignored`, or it has no config file. */
  SKIPPED: 'skipped',
} as const);
