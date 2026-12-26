/**
 * @fileoverview
 * @summary Copies the WebKrnl modules of the enhanced layer into the site, with their licenses.
 * @description
 * The enhanced layer runs WebKrnl in the browser. The site has no bundler, so the build
 * copies the ES modules from the installed `dist` folders. A WebKrnl package is a group of
 * features (`@webkrnl/state` has Device, Settings, Storage and Sync), and the layer needs one
 * feature of each. So the build starts at the entry modules of {@linkcode VENDORED_MODULES}
 * and copies only the files that they import:
 *
 * ```text
 *   dist/settings/index.js --imports--> dist/settings/settings.js --> ... --> @webkrnl/core
 *
 *   @webkrnl/<name>/dist/<path>.js --> assets/js/vendor/webkrnl/<name>/<path>.js
 *   @webkrnl/<name>/LICENSE        --> assets/js/vendor/webkrnl/<name>/LICENSE
 * ```
 *
 * The base script maps the specifiers to these files with an import map. The version is the
 * canary build of the catalog (A-36).
 *
 * @example
 * Add the WebKrnl files to a site
 * ```ts
 * for (const [path, content] of vendorFiles()) files.set(path, content);
 * ```
 * @author MathAid
 */

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @summary The entry modules of the enhanced layer: the specifier of the import map, and the file under the vendor folder.
 * @description
 * `@webkrnl/state/settings` and the two like it are names of the import map only. The
 * packages do not export these paths, so an update of WebKrnl can move them. Then
 * {@linkcode vendorFiles} throws, and the tests show it. `assets/js/base.js` has a copy of
 * this table, and a test compares the two.
 * @type {Readonly<Record<string, string>>}
 * @public
 */
export const VENDORED_MODULES: Readonly<Record<string, string>> = {
  '@webkrnl/core': 'core/index.js',
  '@webkrnl/security/auth': 'security/auth/index.js',
  '@webkrnl/security/consent': 'security/consent/index.js',
  '@webkrnl/state/settings': 'state/settings/index.js',
  '@webkrnl/branding/design-system': 'branding/design-system/index.js',
  '@webkrnl/transport/realtime': 'transport/realtime/index.js',
};

/**
 * @summary The module scripts of a site that import each other, in `assets/js/`. An import map adds the hash of the build to their addresses.
 * @description `assets/js/base.js` has a copy, and a test compares them. A site has only the ones that it needs.
 * @type {readonly string[]}
 * @public
 */
export const MODULE_SCRIPTS: readonly string[] = [
  'news.js',
  'playground.js',
  'runner-client.js',
  'sign-in.js',
  'sign-in-handlers.js',
];

/**
 * @summary The modules that only the playground loads, by import specifier. A site with no runner server does not have them.
 * @type {ReadonlySet<string>}
 * @internal
 */
export const PLAYGROUND_MODULES: ReadonlySet<string> = new Set(['@webkrnl/transport/realtime']);

/**
 * @summary The module that only a site with sign-in loads, by import specifier.
 * @type {string}
 * @internal
 */
export const SIGN_IN_MODULE = '@webkrnl/security/auth';

/**
 * @summary The options of {@linkcode vendorFiles}.
 * @internal
 */
export interface IVendorOptions {
  /** Adds the modules of the playground. Default: `false`. */
  readonly playground?: boolean;
  /** Adds the module of the sign-in. Default: `false`. */
  readonly signIn?: boolean;
}

/**
 * @summary The folder of the WebKrnl modules, in the folder of the version.
 * @type {string}
 * @public
 */
export const VENDOR_FOLDER = 'assets/js/vendor/webkrnl';

/**
 * @summary The folder beside this module where a release of this package has the WebKrnl modules for the browser. The repository has no such folder.
 * @type {string}
 * @internal
 */
export const BROWSER_COPY = 'webkrnl-browser';

/**
 * @summary The specifier of each static import or re-export of an ES module of WebKrnl.
 * @type {RegExp}
 */
const IMPORT = /^(?:import|export)\s+(?:[\w$*{}\s,]+\sfrom\s+)?["']([^"']+)["']/gm;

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
 * @throws {Error} When the package is not installed.
 *
 * @internal
 */
export function distOf(name: string): string {
  const places = createRequire(import.meta.url).resolve.paths(`@webkrnl/${name}`) ?? [];
  const found = [
    // `scripts/build-packages.ts` puts the copy beside this module.
    fileURLToPath(new URL(`./${BROWSER_COPY}/${name}/dist`, import.meta.url)),
    ...places.map((place) => join(place, '@webkrnl', name, 'dist')),
  ].find((folder) => existsSync(folder));
  if (found === undefined) {
    throw new Error(`The package @webkrnl/${name} is not installed.`);
  }
  return realpathSync(found);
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
 * @throws {Error} When a WebKrnl package is not installed, when a module is not there, or
 * when a module imports a name that the import map does not have.
 *
 * @public
 */
export function vendorFiles(options: IVendorOptions = {}): Map<string, string> {
  const files = new Map<string, string>();
  const queue = Object.entries(VENDORED_MODULES)
    .filter(
      ([specifier]) =>
        (options.playground === true || !PLAYGROUND_MODULES.has(specifier)) &&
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
    const source = join(dist, path.slice(name.length + 1));
    if (!existsSync(source)) {
      throw new Error(`The WebKrnl module "${path}" is not in the installed packages.`);
    }
    const text = readFileSync(source, 'utf8');
    files.set(target, text);
    const license = join(dist, '..', 'LICENSE');
    if (existsSync(license)) {
      files.set(`${VENDOR_FOLDER}/${name}/LICENSE`, readFileSync(license, 'utf8'));
    }
    for (const [, specifier = ''] of text.matchAll(IMPORT)) {
      const next = specifier.startsWith('.')
        ? posix.join(posix.dirname(path), specifier)
        : VENDORED_MODULES[specifier];
      if (next === undefined) {
        throw new Error(`"${path}" imports "${specifier}", which the import map does not have.`);
      }
      queue.push(next);
    }
  }
  return files;
}
