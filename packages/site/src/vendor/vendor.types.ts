/**
 * @fileoverview
 * @summary The types of the copy of WebKrnl for the browser.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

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
 * @summary What is wrong with the copy of WebKrnl.
 *
 * | Kind             | Meaning                                                  |
 * | ---------------- | -------------------------------------------------------- |
 * | `not-installed`  | A package of WebKrnl is not installed                    |
 * | `no-module`      | The installed package does not have a module that is needed |
 * | `not-in-the-map` | A module imports a name that the import map does not have |
 * @public
 */
export type TVendorProblem = 'not-installed' | 'no-module' | 'not-in-the-map';
