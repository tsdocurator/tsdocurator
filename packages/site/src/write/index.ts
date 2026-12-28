/**
 * @fileoverview
 * @summary Writes the files of the site to a folder, and does not overwrite folders that tsdocurator did not make.
 * @description
 * {@linkcode writeSite} writes a marker file, `.tsdocurator-output`, in the output folder. It
 * writes to a folder only in these cases:
 *
 * | Folder                           | Result                                        |
 * | -------------------------------- | --------------------------------------------- |
 * | not there, or empty              | writes the site and the marker                |
 * | has the marker                   | removes the old files of the version, then writes |
 * | has files and no marker          | throws, and writes nothing                    |
 *
 * Only the folders that the build replaces lose files, so the other versions of a versioned
 * site stay.
 *
 * @example
 * Write a site
 * ```ts
 * writeSite(generateSite(model).files, 'docs-out');
 * ```
 * @author MathAid
 */

export { OUTPUT_MARKER } from './write.const.ts';
export { OutputFolderError } from './write.error.ts';
export { writeSite } from './write.ts';
export type { IWriteOptions, TOutputProblem } from './write.types.ts';
