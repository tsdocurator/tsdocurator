/**
 * @fileoverview
 * @summary The helpers of the public part of a model.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

/**
 * @summary Joins the folder of a project and a file of the project.
 * @param {string} dir The folder, `''` for the root.
 * @param {string} file The file, relative to the folder.
 * @returns {string} The file, relative to the workspace root.
 */
export function inProject(dir: string, file: string): string {
  return dir === '' ? file : `${dir}/${file}`;
}

/**
 * @summary Keeps the entries of a record whose key and value pass a test.
 * @template T The type of the values.
 * @param {Readonly<Record<string, T>>} record The record.
 * @param {(key: string, value: T) => boolean} keep The test.
 * @returns {Record<string, T>} The entries that stay.
 */
export function pick<T>(
  record: Readonly<Record<string, T>>,
  keep: (key: string, value: T) => boolean,
): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([key, value]) => keep(key, value)));
}
