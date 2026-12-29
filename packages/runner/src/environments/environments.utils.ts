/**
 * @fileoverview
 * @summary The helpers of the environments.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

/**
 * @summary Removes the packages of the workspace from a manifest. They come from the source, and a
 * registry does not always have them.
 * @param {string} manifest The text of the manifest.
 * @param {ReadonlySet<string>} local The names of the packages of the workspace.
 * @returns {string} The text of the manifest to install.
 */
export function withoutLocal(manifest: string, local: ReadonlySet<string>): string {
  const value = JSON.parse(manifest) as Record<string, unknown>;
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    const names = value[field];
    if (names !== null && typeof names === 'object') {
      value[field] = Object.fromEntries(Object.entries(names).filter(([name]) => !local.has(name)));
    }
  }
  return JSON.stringify(value, null, 2);
}
