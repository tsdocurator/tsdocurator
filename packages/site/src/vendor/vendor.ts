/**
 * @fileoverview
 * @summary Copies the WebKrnl modules of the enhanced layer into the site, with their licenses.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dataFilePath } from '@tsdocurator/workspace';

import { isThere, readText } from '../site.io.ts';
import {
  BROWSER_COPY,
  IMPORT,
  PLAYGROUND_MODULES,
  SIGN_IN_MODULE,
  VENDOR_FOLDER,
  VENDORED_MODULES,
} from './vendor.const.ts';
import { VendorError } from './vendor.error.ts';
import { packagePlaces, realPath } from './vendor.io.ts';
import type { IVendorOptions } from './vendor.types.ts';

/**
 * @summary Returns the `dist` folder of a WebKrnl package: the copy in a release of this package, or the installed one.
 *
 * @description
 * The packages of WebKrnl have no entry for `require`, and a test runner on Deno has no
 * `import.meta.resolve`. So the function looks in the `node_modules` folders itself.
 *
 * @example
 * Example 1: The core
 * ```ts
 * distOf('core'); // '/repo/node_modules/.pnpm/…/@webkrnl/core/dist'
 * ```
 *
 * @example
 * Example 2: A package that is not installed
 * ```ts
 * distOf('nothing'); // throws
 * ```
 *
 * @param {string} name The name of the package, without its scope.
 * @returns {string} The folder, with no links in its path.
 *
 * @throws {VendorError} When the package is not installed.
 *
 * @internal
 */
export function distOf(name: string): string {
  const places = packagePlaces(`@webkrnl/${name}`);
  const found = [
    // `scripts/build-packages.ts` puts the copy beside this module.
    fileURLToPath(new URL(`../${BROWSER_COPY}/${name}/dist`, import.meta.url)),
    ...places.map((place) => join(place, '@webkrnl', name, 'dist')),
  ].find((folder) => isThere(folder));
  if (found === undefined) {
    throw new VendorError('not-installed', `The package @webkrnl/${name} is not installed.`);
  }
  return realPath(found);
}

/**
 * @summary Returns the files of the WebKrnl modules for the enhanced layer.
 *
 * @description
 * The function starts at the modules of {@linkcode VENDORED_MODULES} and follows their
 * imports. It returns each module that it reaches, and the `LICENSE` of each package (ISC
 * requires the notice with copies).
 *
 * @example
 * Example 1: The entry module of the core
 * ```ts
 * vendorFiles().has('assets/js/vendor/webkrnl/core/index.js'); // true
 * ```
 *
 * @example
 * Example 2: The size of the vendored code
 * ```ts
 * [...vendorFiles().values()].reduce((sum, text) => sum + text.length, 0);
 * ```
 *
 * @returns {Map<string, string>} The files, by path in the folder of the version.
 *
 * @throws {VendorError} When a WebKrnl package is not installed, when a module is not there, or
 * when a module imports a name that the import map does not have.
 *
 * @public
 */
export function vendorFiles(options: IVendorOptions = {}): Map<string, string> {
  const files = new Map<string, string>();
  const queue = Object.entries(VENDORED_MODULES)
    .filter(
      ([specifier]) =>
        (options.playground === true || !PLAYGROUND_MODULES.includes(specifier)) &&
        (options.signIn === true || specifier !== SIGN_IN_MODULE),
    )
    .map(([, path]) => path);
  for (let path = queue.pop(); path !== undefined; path = queue.pop()) {
    const target = `${VENDOR_FOLDER}/${path}`;
    if (files.has(target)) {
      continue;
    }
    const name = path.slice(0, path.indexOf('/'));
    const dist = distOf(name);
    const source = dataFilePath(join(dist, path.slice(name.length + 1)));
    if (!isThere(source)) {
      throw new VendorError(
        'no-module',
        `The WebKrnl module "${path}" is not in the installed packages.`,
      );
    }
    const text = readText(source);
    files.set(target, text);
    const license = join(dist, '..', 'LICENSE');
    if (isThere(license)) {
      files.set(`${VENDOR_FOLDER}/${name}/LICENSE`, readText(license));
    }
    for (const [, specifier = ''] of text.matchAll(IMPORT)) {
      const next = specifier.startsWith('.')
        ? posix.join(posix.dirname(path), specifier)
        : VENDORED_MODULES[specifier];
      if (next === undefined) {
        throw new VendorError(
          'not-in-the-map',
          `"${path}" imports "${specifier}", which the import map does not have.`,
        );
      }
      queue.push(next);
    }
  }
  return files;
}
