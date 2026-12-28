/**
 * @fileoverview
 * @summary The frame of each page: the header, the left panel, the main content and the footer.
 * @description
 * Each page module gives its content as an {@linkcode IShell}, and {@linkcode layout} makes one
 * complete HTML document with the anatomy of the design deck (`docs/DESIGN.md` section 3). The
 * documents are readable with no JavaScript (section 9.2 of `docs/ARCHITECTURE.md`). Every text
 * from the model is escaped.
 *
 * ```text
 *   <header>  menu (phone), logo and site name
 *   <nav>     package bar: the packages, then the entry points of the current package
 *   <nav>     sidebar: the overview and the symbols of the module by kind, then the
 *             module tree (base script). Tablet: an icon rail. Phone: a drawer (:target).
 *   <main>    breadcrumbs, then the page
 *   <aside>   "On this page"
 *   <footer>
 * ```
 *
 * Icons are `<span class="tdc-icon tdc-i-<name>">` elements. The names are the names of the icon
 * map of `@tsdocurator/theme`. The class names start with `tdc-`, so a theme can style them
 * without clashes.
 *
 * The module is internal: `generateSite` is the public function.
 * @author MathAid
 */

export { NOT_FOUND } from './layout.const.ts';
export { layout, notFoundPage, titleHtml } from './layout.ts';
export type { ICrumb, IShell, ITocEntry } from './layout.types.ts';
