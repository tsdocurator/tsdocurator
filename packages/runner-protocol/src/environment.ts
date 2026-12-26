/**
 * @fileoverview
 * @summary The hash of an environment, which the docs build and the server both compute.
 * @description
 * ```text
 *   package.json --> text with LF line ends --> SHA-256 --> "sha256-<64 hexadecimal digits>"
 * ```
 *
 * @example
 * The hash of a manifest file
 * ```ts
 * environmentHash(manifestText(readFileSync('docs/examples.package.json', 'utf8')));
 * ```
 * @author MathAid
 */

import { createHash } from 'node:crypto';

/**
 * @summary Returns the text of a manifest with LF line ends, so that it has one hash on every system.
 *
 * @example
 * Example 1: A file from Windows
 * ```ts
 * manifestText('{\r\n}\r\n'); // '{\n}\n'
 * ```
 *
 * @example
 * Example 2: Before the hash
 * ```ts
 * environmentHash(manifestText(readFileSync('package.json', 'utf8')));
 * ```
 *
 * @param {string} text The text of the file.
 * @returns {string} The text.
 *
 * @public
 */
export function manifestText(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

/**
 * @summary Returns the hash of a manifest, as the protocol writes it.
 *
 * @example
 * Example 1: An empty manifest
 * ```ts
 * environmentHash('{}'); // 'sha256-44136fa355b3678a...'
 * ```
 *
 * @example
 * Example 2: The hash of a client is right
 * ```ts
 * if (environmentHash(params.manifest) !== params.hash) refuse(ERROR_CODE.INVALID_PARAMS);
 * ```
 *
 * @param {string} manifest The text of the manifest.
 * @returns {string} The hash.
 *
 * @public
 */
export function environmentHash(manifest: string): string {
  return `sha256-${createHash('sha256').update(manifest, 'utf8').digest('hex')}`;
}
