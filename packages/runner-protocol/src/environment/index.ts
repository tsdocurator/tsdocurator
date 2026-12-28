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

export { environmentHash, manifestText } from './environment.ts';
