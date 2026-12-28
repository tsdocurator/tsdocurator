/**
 * @fileoverview
 * @summary The header of a page: the search, the versions, the languages and the appearance.
 * @description
 * Each part is a function that gives HTML with no script in it. The scripts of the site add the
 * behavior, so a page with no JavaScript still shows its content.
 *
 * The module is internal: `generateSite` is the public function.
 * @author MathAid
 */

export {
  accountHtml,
  appearanceHtml,
  headerLinksHtml,
  languageHtml,
  newsHtml,
  searchHtml,
  socialRegion,
  versionHtml,
} from './header.ts';
