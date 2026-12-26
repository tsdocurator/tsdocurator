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

import { escapeHtml, escapeUrl } from './html.ts';
import { layout, titleHtml, type ISiteContext } from './pages.ts';
import { relativeUrl } from './urls.ts';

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

/**
 * @summary The path of the module with the handlers, in the version folder.
 * @type {string}
 * @internal
 */
export const HANDLERS_FILE = 'assets/js/sign-in-handlers.js';

/**
 * @summary Writes the public page in place of a protected page.
 *
 * @description
 * The page says only that the reader must sign in: no title, no summary and no name of the
 * protected page. Search engines do not list it. `assets/js/sign-in.js` shows the button.
 *
 * @example
 * Example 1: One page
 * ```ts
 * files.set(path, lockedPage(site, path));
 * ```
 *
 * @example
 * Example 2: The mark for the script
 * ```ts
 * lockedPage(site, path).includes(' data-locked'); // true
 * ```
 *
 * @param {ISiteContext} site The site, with its public model.
 * @param {string} path The output path of the page.
 * @returns {string} The HTML document.
 *
 * @internal
 */
export function lockedPage(site: ISiteContext, path: string): string {
  const t = site.i18n.t;
  const title = site.i18n.text('signIn.title');
  return layout(site, {
    path,
    title,
    crumbs: [{ label: site.i18n.text('nav.overview'), path: site.plan.overview }, { label: title }],
    main: `<article class="tdc-locked">${titleHtml(['private'], t('signIn.title'), '', false)}
<p class="tdc-locked-text">${t('signIn.locked')}</p>
<p><button type="button" class="tdc-button tdc-sign-in-open" hidden>${t('signIn.open')}</button></p>
<p class="tdc-sign-in-status" role="status"></p>
<noscript><p>${t('signIn.noScript')}</p></noscript>
</article>`,
    toc: [],
    isLocked: true,
  });
}

/**
 * @summary Makes a function that moves the addresses that need a token from `src`, `href` and `poster` to `data-tdc-*` attributes.
 *
 * @description
 * The value of the new attribute is the output path of the file, which is also its path on the
 * content server. The function works on a whole page, or on one part of it.
 *
 * @example
 * Example 1: An image that only a protected document has
 * ```ts
 * lockAddresses('1.0.0/en/tree.html', ['1.0.0/files/a.png'])('<img src="../files/a.png">');
 * // '<img data-tdc-src="1.0.0/files/a.png">'
 * ```
 *
 * @example
 * Example 2: Every other address stays
 * ```ts
 * lockAddresses('1.0.0/en/tree.html', [])('<a href="index.html">Home</a>');
 * ```
 *
 * @param {string} page The output path of the page.
 * @param {readonly string[]} paths The output paths of the files that need a token.
 * @returns {(html: string) => string} Changes the HTML of the complete page.
 *
 * @internal
 */
export function lockAddresses(page: string, paths: readonly string[]): (html: string) => string {
  const byUrl = new Map(paths.map((path) => [escapeUrl(relativeUrl(page, path)), path] as const));
  return (html) =>
    byUrl.size === 0
      ? html
      : html.replace(/ (src|href|poster)="([^"?#]+)([^"]*)"/g, (all, name: string, url: string) => {
          const path = byUrl.get(url);
          return path === undefined ? all : ` data-tdc-${name}="${escapeHtml(path)}"`;
        });
}
