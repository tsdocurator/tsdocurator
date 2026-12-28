/**
 * @fileoverview
 * @summary Makes every file of the static site from the linked model, in memory.
 * @description
 * {@linkcode generateSite} plans the pages, writes each page with the templates, adds the
 * sidebar data of each project, the design system of `@tsdocurator/theme` and the base
 * script, and returns all files in a map. It does not write to disk, so tests and other
 * tools can read the result. `writeSite` writes the map to a folder.
 *
 * ```text
 *   <out>/<version>/assets/css/site.css             the theme: tokens, icons, components
 *   <out>/<version>/assets/js/theme.js, base.js     theme before paint, base layer
 *   <out>/<version>/assets/icons/<name>.svg, map.json   the icons (P-029)
 *   <out>/<version>/data/nav/<project>.js           the module tree of the sidebar
 *   <out>/<version>/data/version.json, pages.js     the record of the version, and its pages
 *   <out>/<version>/<locale>/index.html             overview
 *   <out>/<version>/<locale>/guide/local-server.html
 *   <out>/<version>/<locale>/api/<module>/...       module and symbol pages
 *   <out>/latest/...                                redirects to the newest release
 *   <out>/index.html, versions.html                 the root pages
 *   <out>/versions.js, versions.json                the list of the versions, written last
 * ```
 *
 * With `signIn`, the model gives two sets of files: the public site, and the protected part for
 * the content server (`protected.ts`).
 *
 * Each version folder has everything that its pages need, so a new build changes nothing in
 * an old version.
 *
 * @example
 * Make the site and count its files
 * ```ts
 * const site = generateSite(model, { version: '1.0.0' });
 * site.files.size;
 * ```
 * @author MathAid
 */

export {
  generateSite,
  refreshRoot,
  type IGeneratedSite,
  type IGenerateOptions,
  type IHeaderLink,
  type INewsOptions,
  type IProtectedPart,
  type ISocialLinks,
  type ISourceOptions,
} from './generate.ts';
