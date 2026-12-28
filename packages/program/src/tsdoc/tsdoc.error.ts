/**
 * @fileoverview
 * @summary The error of the tags of a project.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary A `tsdoc.json` file that cannot be read.
 * @description
 * It does not leave the package. {@linkcode readProjectTags} catches it, and its message
 * becomes a problem of the project, so the docs still build.
 */
export class TsdocFileError extends Error {
  /** The name of the class: `TsdocFileError`. */
  override readonly name = 'TsdocFileError';
}
