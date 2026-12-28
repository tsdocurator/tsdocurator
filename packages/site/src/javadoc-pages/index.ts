/**
 * @fileoverview
 * @summary The Javadoc pages of the site: the hierarchy trees, the deprecated list, the A–Z index and the "Use" pages (P-022).
 * @description
 * These pages show the whole site from one point of view each. They use the shared layout
 * of `pages.ts` and the relations of `relations.ts`.
 *
 * | Page            | Path                               | Has                                                     |
 * | --------------- | ---------------------------------- | ------------------------------------------------------- |
 * | Tree            | `<version>/<locale>/tree.html`     | the class and interface trees of each package           |
 * | Deprecated      | `<version>/<locale>/deprecated.html` | the deprecated symbols and members of each package    |
 * | Index           | `<version>/<locale>/index-all.html`  | every symbol and member, A to Z, with its summary     |
 * | Use             | `<module folder>/~use/<name>.html` | the symbols that use a type, by the kind of use         |
 *
 * Private members are not in these pages, as on the symbol pages.
 *
 * @example
 * Write the index page
 * ```ts
 * files.set(site.plan.index, indexPage(site));
 * ```
 * @author MathAid
 */

export { deprecatedPage, indexPage, treePage, usePage } from './javadoc-pages.ts';
export { packageAnchor, shownSymbols } from './javadoc-pages.utils.ts';
export type { IShownSymbol } from './javadoc-pages.types.ts';
