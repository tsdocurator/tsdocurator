/**
 * @fileoverview
 * @summary The helpers of the new framework project.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

/**
 * @summary Makes a package name from a folder name.
 * @param {string} name The folder name.
 * @returns {string} A name that npm accepts.
 */
export function packageName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[._-]+/, '') || 'docs-app'
  );
}
