/**
 * @fileoverview
 * @summary The constants of the copy of WebKrnl for the browser.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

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
export const VENDORED_MODULES: Readonly<Record<string, string>> = Object.freeze({
  '@webkrnl/core': 'core/index.js',
  '@webkrnl/security/auth': 'security/auth/index.js',
  '@webkrnl/security/consent': 'security/consent/index.js',
  '@webkrnl/state/settings': 'state/settings/index.js',
  '@webkrnl/branding/design-system': 'branding/design-system/index.js',
  '@webkrnl/transport/realtime': 'transport/realtime/index.js',
});

/**
 * @summary The module scripts of a site that import each other, in `assets/js/`. An import map adds the hash of the build to their addresses.
 * @description `assets/js/base.js` has a copy, and a test compares them. A site has only the ones that it needs.
 * @type {readonly string[]}
 * @public
 */
export const MODULE_SCRIPTS: readonly string[] = Object.freeze([
  'news.js',
  'playground.js',
  'runner-client.js',
  'sign-in.js',
  'sign-in-handlers.js',
]);

/**
 * @summary The modules that only the playground loads, by import specifier. A site with no runner server does not have them.
 * @type {readonly string[]}
 * @internal
 */
export const PLAYGROUND_MODULES: readonly string[] = Object.freeze(['@webkrnl/transport/realtime']);

/**
 * @summary The module that only a site with sign-in loads, by import specifier.
 * @type {string}
 * @internal
 */
export const SIGN_IN_MODULE = '@webkrnl/security/auth';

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
export const IMPORT = /^(?:import|export)\s+(?:[\w$*{}\s,]+\sfrom\s+)?["']([^"']+)["']/gm;
