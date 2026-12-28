/**
 * @fileoverview
 * @summary The logo and the favicon of a site: it reads the image files, names their copies in the version folder, and writes the HTML.
 * @description
 * Each version has its own copy, as it has its own styles, so the pages of an old version keep
 * their look. The record of the version names the copies, because the pages of the root use the
 * files of one version:
 *
 * ```text
 *   docs/logo.svg --readBrandImage--> IBrandImage --planBrand--> 1.0.0/assets/brand/logo.svg
 *                                                      |
 *                                                      +--> 1.0.0/data/version.json --> versions.html
 * ```
 *
 * The images are always public, also for a site with sign-in, because every page has the header.
 *
 * @example
 * The logo of a site
 * ```ts
 * generateSite(model, { brand: { logo: readBrandImage('/repo/docs/logo.svg') } });
 * ```
 * @author MathAid
 */

export { brandHtml, brandIcons, planBrand, readBrandImage } from './brand.ts';
export { isBrand } from './brand.schema.ts';
export type {
  IBrandFile,
  IBrandImage,
  IBrandOptions,
  IBrandPlace,
  IBrandRecord,
} from './brand.types.ts';
