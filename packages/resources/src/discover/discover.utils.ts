/**
 * @fileoverview
 * @summary The helpers of the discovery of resources.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { posix } from 'node:path';

import type { IResourceProject } from './discover.types.ts';

/**
 * @summary Turns a local address of a document into a path relative to the workspace root.
 *
 * @description
 * The anchor and the query are removed, and `%` escapes are decoded. An address that
 * starts with `/` is relative to the root, as on GitHub. A remote address (with a scheme
 * or `//`) and an anchor alone give `undefined`. A path that leaves the root gives `..`.
 *
 * @example
 * Example 1: A relative link
 * ```ts
 * resolveLocalLink('docs/GUIDE.md', '../README.md#install'); // 'README.md'
 * ```
 *
 * @example
 * Example 2: Remote addresses and anchors
 * ```ts
 * resolveLocalLink('docs/GUIDE.md', 'https://example.com'); // undefined
 * resolveLocalLink('docs/GUIDE.md', '#install'); // undefined
 * ```
 *
 * @param {string} from The document, relative to the root.
 * @param {string} href The address.
 * @returns {string | undefined} The path, `..` when it leaves the root, or `undefined`.
 *
 * @public
 */
export function resolveLocalLink(from: string, href: string): string | undefined {
  const address = href.trim();
  if (address === '' || address.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(address)) {
    return undefined;
  }
  if (address.startsWith('//')) {
    return undefined;
  }
  let path = address.split('#')[0]?.split('?')[0] ?? '';
  try {
    path = decodeURIComponent(path);
  } catch {
    // A malformed escape: keep the address as written.
  }
  if (path === '') {
    return undefined;
  }
  const joined = path.startsWith('/')
    ? posix.normalize(path.slice(1))
    : posix.normalize(posix.join(posix.dirname(from), path));
  return joined.startsWith('../') || joined === '..' ? '..' : joined.replace(/\/$/, '');
}

/**
 * @summary Lists the files that can be the translation of a whole file.
 * @param {string} path The source, relative to the root, for example `docs/GUIDE.md`.
 * @param {string} locale The locale, for example `pt-BR`.
 * @returns {string[]} `docs/GUIDE.pt-BR.md` and `docs/pt-BR/GUIDE.md`.
 */
export function translationFiles(path: string, locale: string): string[] {
  const folder = posix.dirname(path);
  const name = posix.basename(path);
  return [
    posix.join(folder, name.replace(/(\.(?:md|markdown|html?))$/i, `.${locale}$1`)),
    posix.join(folder, locale, name),
  ];
}

/**
 * @summary Finds the deepest project whose folder has a file.
 * @param {readonly IResourceProject[]} projects The projects.
 * @param {string} path The file, relative to the root.
 * @returns {string | undefined} The name of the project.
 */
export function projectOf(projects: readonly IResourceProject[], path: string): string | undefined {
  let best: IResourceProject | undefined;
  for (const project of projects) {
    if (project.dir === '' || path.startsWith(`${project.dir}/`)) {
      if (best === undefined || project.dir.length > best.dir.length) {
        best = project;
      }
    }
  }
  return best?.name;
}
