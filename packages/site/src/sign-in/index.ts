/**
 * @fileoverview
 * @summary The generator side of the sign-in: the public page of a protected page, and the addresses that need a token (M10.3).
 * @description
 * A static web server gives every file to everybody. So a protected page is not in the output
 * folder at all. In its place there is a page that only asks the reader to sign in. The complete
 * page is in the protected folder, and a content server gives it to a reader with a token.
 *
 * ```text
 *   docs-out/1.0.0/en/api/secret/index.html             "Sign in to read this page"
 *   docs-out-protected/1.0.0/en/api/secret/index.html   the complete page
 *
 *   browser --(token)--> content server --> complete page --> assets/js/sign-in.js shows it
 * ```
 *
 * A complete page can load files that are only in the protected folder too, such as an image.
 * The browser sends no token for an `<img>`, so {@linkcode lockAddresses} moves these addresses
 * to `data-tdc-*` attributes. `assets/js/sign-in.js` loads the files with the token.
 *
 * @example
 * The public page of a protected page
 * ```ts
 * lockedPage(site, '1.0.0/en/api/~40fx/secret/index.html');
 * ```
 * @author MathAid
 */

export { HANDLERS_FILE } from './sign-in.const.ts';
export { lockAddresses, lockedPage } from './sign-in.ts';
export type { ISignInOptions } from './sign-in.types.ts';
