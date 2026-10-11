/**
 * @fileoverview
 * @summary Copies the WebKrnl packages of the enhanced layer into the site, with their licenses.
 * @description
 * The enhanced layer runs WebKrnl in the browser. The site has no bundler, so the build
 * copies the ES modules of each package from its installed `dist` folder:
 *
 * ```text
 *   node_modules/@webkrnl/<name>/dist/**\/*.js --> assets/js/vendor/webkrnl/<name>/
 *   node_modules/@webkrnl/<name>/LICENSE      --> assets/js/vendor/webkrnl/<name>/LICENSE
 * ```
 *
 * The modules import each other by the bare name `@webkrnl/core`. The base script maps the
 * names to these folders with an import map. The version is the exact version of the
 * catalog (A-36).
 *
 * @example
 * Add the WebKrnl files to a site
 * ```ts
 * for (const [path, content] of vendorFiles()) files.set(path, content);
 * ```
 * @author MathAid
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @summary The WebKrnl packages of the enhanced layer, in import-map order.
 * @type {readonly string[]}
 * @public
 */
export const VENDORED_PACKAGES: readonly string[] = [
  'core',
  'consent',
  'settings',
  'design-system',
];

/**
 * @summary The folder of the WebKrnl modules in the output folder.
 * @type {string}
 * @public
 */
export const VENDOR_FOLDER = 'assets/js/vendor/webkrnl';

/**
 * @summary Lists the JavaScript files under a folder, with paths relative to it.
 * @param {string} folder The folder.
 * @param {string} [base] The folder that the paths are relative to. Default: `folder`.
 * @returns {string[]} The paths, with `/` separators.
 */
function scripts(folder: string, base = folder): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return scripts(path, base);
    }
    return entry.name.endsWith('.js') ? [relative(base, path).split('\\').join('/')] : [];
  });
}

/**
 * @summary Returns the files of the WebKrnl modules for the enhanced layer.
 *
 * @description
 * The function finds each package of {@linkcode VENDORED_PACKAGES} from this package, and
 * returns its `dist` JavaScript and its `LICENSE` (ISC requires the notice with copies). It
 * skips the type declarations.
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
 * @returns {Map<string, string>} The files, by path in the output folder.
 *
 * @throws {Error} When a WebKrnl package is not installed.
 *
 * @public
 */
export function vendorFiles(): Map<string, string> {
  const files = new Map<string, string>();
  for (const name of VENDORED_PACKAGES) {
    const entry = fileURLToPath(import.meta.resolve(`@webkrnl/${name}`));
    const dist = dirname(entry);
    // The testing helpers of the core are for tests, not for pages.
    for (const path of scripts(dist).filter((each) => !each.startsWith('testing/'))) {
      files.set(`${VENDOR_FOLDER}/${name}/${path}`, readFileSync(join(dist, path), 'utf8'));
    }
    const license = join(dist, '..', 'LICENSE');
    if (existsSync(license)) {
      files.set(`${VENDOR_FOLDER}/${name}/LICENSE`, readFileSync(license, 'utf8'));
    }
  }
  return files;
}
