/**
 * @fileoverview
 * @summary The page templates: the shared layout, and the overview, module, symbol and guide pages.
 * @description
 * Each template returns one complete HTML document with the anatomy of the design deck
 * (`docs/DESIGN.md` section 3). The documents are readable with no JavaScript (section 9.2
 * of `docs/ARCHITECTURE.md`). Every text from the model is escaped.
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
 * Icons are `<span class="tdc-icon tdc-i-<name>">` elements. The names are the names of
 * the icon map of `@tsdocurator/theme`. The class names start with `tdc-`, so a theme can
 * style them without clashes.
 *
 * @example
 * Write the page of a symbol
 * ```ts
 * const html = symbolPage(site, page);
 * ```
 * @author MathAid
 */

export {
  badgesHtml,
  docFileOf,
  docOf,
  guidePage,
  heritageLinkHtml,
  hrefOf,
  icon,
  layout,
  localePath,
  localHrefOf,
  modulePage,
  navFileOf,
  NOT_FOUND,
  notFoundPage,
  renderContext,
  symbolPage,
  titleHtml,
  type ICrumb,
  type ILandingOptions,
  type IShell,
  type ISignInPlan,
  type ISiteContext,
  type ITocEntry,
} from './pages.ts';
