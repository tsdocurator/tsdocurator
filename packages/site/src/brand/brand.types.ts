/**
 * @fileoverview
 * @summary The types of the logo and the favicon.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary An image file of the brand.
 * @public
 */
export interface IBrandImage {
  /** The path of the file. */
  readonly file: string;
  /** The SHA-256 of the file. It is a part of the hash of the build, so a browser never shows an old logo. */
  readonly hash: string;
  /** The width in pixels, when the file says it. */
  readonly width?: number;
  /** The height in pixels, when the file says it. */
  readonly height?: number;
}

/**
 * @summary The logo and the favicon of a site.
 * @public
 */
export interface IBrandOptions {
  /** The logo in the header. Default: the first letter of the title. */
  readonly logo?: IBrandImage;
  /** The logo for the dark themes. Default: `logo`. */
  readonly logoDark?: IBrandImage;
  /** Shows the title beside the logo. Use `false` for a logo that has the name in it. Screen readers always get the title. Default: `true`. */
  readonly showsTitle?: boolean;
  /** The icon in the tabs of a browser. Default: none. */
  readonly favicon?: IBrandImage;
  /** The icon for a system with dark colors. Default: `favicon`. */
  readonly faviconDark?: IBrandImage;
}

/**
 * @summary A copy of an image in a version folder.
 * @public
 */
export interface IBrandFile {
  /** The path in the version folder, such as `assets/brand/logo.svg`. */
  readonly path: string;
  /** The width in pixels. */
  readonly width?: number;
  /** The height in pixels. */
  readonly height?: number;
}

/**
 * @summary The logo and the favicon of a version, in its record.
 * @public
 */
export interface IBrandRecord {
  /** The logo. */
  readonly logo?: IBrandFile;
  /** The logo for the dark themes. */
  readonly logoDark?: IBrandFile;
  /** `false` when only screen readers get the title. */
  readonly showsTitle?: boolean;
  /** The favicon. */
  readonly favicon?: IBrandFile;
  /** The favicon for a system with dark colors. */
  readonly faviconDark?: IBrandFile;
}

/**
 * @summary The place of a version that has a brand.
 * @internal
 */
export interface IBrandPlace {
  /** The version folder. */
  readonly folder: string;
  /** The hash of the build of the version. */
  readonly build: string;
  /** The brand, when the version has one. */
  readonly brand?: IBrandRecord;
}
