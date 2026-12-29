/**
 * @fileoverview
 * @summary The errors of the generated zone.
 * @description
 * Each error has a `name`, so a caller can identify it and does not read the message.
 * @author MathAid
 */

/**
 * @summary The error for a generated file that the user changed.
 * @public
 */
export class EditedZoneError extends Error {
  /** The files, relative to the project. */
  readonly files: readonly string[];

  /**
   * @summary Makes the error.
   * @param {readonly string[]} files The files, relative to the project.
   */
  constructor(files: readonly string[]) {
    super(
      `These generated files have a change, so the build stops and writes nothing:\n${files
        .map((file) => `  ${file}\n`)
        .join('')}Move the change to a file of your own, or use --force to replace them.`,
    );
    this.files = files;
  }
}
