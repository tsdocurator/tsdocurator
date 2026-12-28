/**
 * @fileoverview
 * @summary The types of the sign-in of a reader.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The sign-in of a site.
 * @public
 */
export interface ISignInOptions {
  /** The globs of the protected files, relative to the workspace root, such as `packages/secret/**`. `**` protects the whole site. */
  readonly protect: readonly string[];
  /** The address of the content server: `https://docs-content.example.com/`, or a path on the server of the site, such as `/protected/`. */
  readonly content: string;
  /** The text of the ES module with the handlers of `createAuth` of `@webkrnl/security`. */
  readonly handlers: string;
  /** `password`: a dialog asks for the name and the password, and `login` gets them. `none`: the button calls `login`, for a sign-in page of another server. Default: `none`. */
  readonly form?: 'password' | 'none';
}
