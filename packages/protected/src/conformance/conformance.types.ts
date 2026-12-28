/**
 * @fileoverview
 * @summary The types of the check of a content server.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary The options of {@linkcode checkContentServer}.
 * @public
 */
export interface IContentCheckOptions {
  /** The address of the content server, for example `https://docs-content.example.com/`. */
  readonly url: string;
  /** The path of a file that the server has, for example `1.0.0/en/index.html`. */
  readonly path: string;
  /** A token that can read the file. */
  readonly token: string;
  /** The origin of the docs site. Default: none, and the CORS rules are not checked. */
  readonly origin?: string;
  /** The path of a file that the token must not get, to check the answer 403. Default: none. */
  readonly deniedPath?: string;
}

/**
 * @summary The result of one rule.
 * @public
 */
export interface IContentCheck {
  /** The rule, as a sentence. */
  readonly rule: string;
  /** `true` when the server keeps the rule. */
  readonly ok: boolean;
  /** What the server did. */
  readonly detail: string;
}
