/**
 * @fileoverview
 * @summary The validators of the discovery of resources.
 * @description
 * They have no I/O. A check that finds a problem says what to change.
 * @author MathAid
 */

import { posix } from 'node:path';
import type { TResourceType } from '@tsdocurator/core/model';
import { RESOURCE_TYPES, SECRET_FILES } from './discover.const.ts';

/**
 * @summary Tells if a path names a Markdown file.
 * @param {string} path The path.
 * @returns {boolean} `true` for `.md` and `.markdown`.
 */
export function isMarkdown(path: string): boolean {
  return /\.(md|markdown)$/i.test(path);
}

/**
 * @summary Tells if a file can hold a secret, by its name.
 *
 * @description
 * The names are `.env` and `.env.*`, keys and certificates (`.pem`, `.key`, `.p12`,
 * `.pfx`, `.jks`, `.keystore`, `.kdbx`), SSH keys (`id_rsa`, `id_ed25519` and the others,
 * with or without `.pub`), and `.npmrc` and `.netrc`, which can hold tokens.
 *
 * @example
 * Example 1: A key is a secret
 * ```ts
 * isSecretFile('certs/server.key'); // true
 * ```
 *
 * @example
 * Example 2: An image is not
 * ```ts
 * isSecretFile('docs/logo.png'); // false
 * ```
 *
 * @param {string} path The path of the file.
 * @returns {boolean} `true` when the file must not be copied.
 *
 * @public
 */
export function isSecretFile(path: string): boolean {
  const name = posix.basename(path);
  return SECRET_FILES.some((pattern) => pattern.test(name));
}

/**
 * @summary Says if a text is the name of a layout for a resource.
 * @param {string} name The `type` of a front matter.
 * @returns {boolean} `true` for a name in {@linkcode RESOURCE_TYPES}.
 */
export function isResourceType(name: string): name is TResourceType {
  return RESOURCE_TYPES.some((type) => type === name);
}
