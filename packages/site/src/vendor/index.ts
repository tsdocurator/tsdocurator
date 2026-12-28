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

export {
  BROWSER_COPY,
  MODULE_SCRIPTS,
  PLAYGROUND_MODULES,
  SIGN_IN_MODULE,
  VENDOR_FOLDER,
  VENDORED_MODULES,
} from './vendor.const.ts';
export { distOf, vendorFiles } from './vendor.ts';
export { VendorError } from './vendor.error.ts';
export type { IVendorOptions, TVendorProblem } from './vendor.types.ts';
