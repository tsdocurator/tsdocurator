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

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { escapeHtml, escapeUrl } from './html.ts';
import type { IPageIcon } from './page-writer.ts';

/**
 * @summary The types of image that a logo or a favicon can have, by file extension.
 * @type {Readonly<Record<string, string>>}
 */
const TYPES: Readonly<Record<string, string>> = {
  /** A drawing: sharp at each size. */
  '.svg': 'image/svg+xml',
  /** A picture. */
  '.png': 'image/png',
  /** An icon file with one or more sizes. */
  '.ico': 'image/x-icon',
  /** A picture. */
  '.gif': 'image/gif',
  /** A picture. */
  '.webp': 'image/webp',
  /** A picture. */
  '.avif': 'image/avif',
  /** A picture. */
  '.jpg': 'image/jpeg',
  /** A picture. */
  '.jpeg': 'image/jpeg',
};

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
 * @summary Reads the size of an image from the start of its file.
 * @param {string} extension The extension, in lower case.
 * @param {Buffer} data The file.
 * @returns {Pick<IBrandImage, 'width' | 'height'>} The size, or an empty object when the file does not say it.
 * @throws {TypeError} When the file is not an image of that type.
 */
function sizeOf(extension: string, data: Buffer): Pick<IBrandImage, 'width' | 'height'> {
  if (extension === '.png') {
    if (data.length < 24 || data.toString('latin1', 1, 4) !== 'PNG') {
      throw new TypeError('it is not a PNG image');
    }
    return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  }
  if (extension === '.svg') {
    const root = /<svg\b[^>]*>/i.exec(data.toString('utf8'))?.[0];
    if (root === undefined) {
      throw new TypeError('it is not an SVG image');
    }
    const lengthOf = (name: string): number =>
      Number(
        new RegExp(`\\s${name}\\s*=\\s*["']\\s*([\\d.]+)(?:px)?\\s*["']`, 'i').exec(root)?.[1],
      );
    const box = /\sviewBox\s*=\s*["']([^"']+)["']/i
      .exec(root)?.[1]
      ?.trim()
      .split(/[\s,]+/);
    const [width, height] = [
      lengthOf('width') || Number(box?.[2]),
      lengthOf('height') || Number(box?.[3]),
    ];
    return width > 0 && height > 0 ? { width, height } : {};
  }
  return {};
}

/**
 * @summary Reads an image file for the logo or the favicon.
 *
 * @description
 * The type comes from the extension: SVG, PNG, ICO, GIF, WebP, AVIF or JPEG. So a wrong path in a
 * config, such as the path of a `.env` file, never puts that file on the site. The size of an SVG
 * or a PNG goes into the HTML, so the header does not move when the image loads.
 *
 * @example
 * Example 1: A logo
 * ```ts
 * readBrandImage('/repo/docs/logo.svg'); // { file: '/repo/docs/logo.svg', hash: '9f2c…', width: 120, height: 32 }
 * ```
 *
 * @example
 * Example 2: A file that is not an image
 * ```ts
 * readBrandImage('/repo/package.json'); // throws a TypeError
 * ```
 *
 * @param {string} file The path of the file.
 * @returns {IBrandImage} The image.
 * @throws {TypeError} When the file is not an image of a type that browsers show.
 * @throws {Error} When the file cannot be read.
 *
 * @public
 */
export function readBrandImage(file: string): IBrandImage {
  const extension = extname(file).toLowerCase();
  if (TYPES[extension] === undefined) {
    throw new TypeError(`use an image: ${Object.keys(TYPES).join(', ')}`);
  }
  const data = readFileSync(file);
  return {
    file,
    hash: createHash('sha256').update(data).digest('hex'),
    ...sizeOf(extension, data),
  };
}

/**
 * @summary Names the copies of the images in a version folder.
 * @param {IBrandOptions | undefined} brand The images.
 * @returns {{ record: IBrandRecord, sources: ReadonlyMap<string, IBrandImage> } | undefined} The record, and the image of each copy, or `undefined` for a site with no images.
 * @internal
 */
export function planBrand(brand: IBrandOptions | undefined):
  | {
      /** The record of the version. */
      readonly record: IBrandRecord;
      /** The images, by the path of their copy in the version folder. */
      readonly sources: ReadonlyMap<string, IBrandImage>;
    }
  | undefined {
  const sources = new Map<string, IBrandImage>();
  const copy = (name: string, image: IBrandImage | undefined): IBrandFile | undefined => {
    if (image === undefined) {
      return undefined;
    }
    const path = `assets/brand/${name}${extname(image.file).toLowerCase()}`;
    sources.set(path, image);
    return {
      path,
      ...(image.width === undefined ? {} : { width: image.width }),
      ...(image.height === undefined ? {} : { height: image.height }),
    };
  };
  const logo = copy('logo', brand?.logo);
  const logoDark = logo === undefined ? undefined : copy('logo-dark', brand?.logoDark);
  const favicon = copy('favicon', brand?.favicon);
  const faviconDark = favicon === undefined ? undefined : copy('favicon-dark', brand?.faviconDark);
  return sources.size === 0
    ? undefined
    : {
        sources,
        record: {
          ...(logo === undefined ? {} : { logo }),
          ...(logoDark === undefined ? {} : { logoDark }),
          ...(logo === undefined || brand?.showsTitle !== false ? {} : { showsTitle: false }),
          ...(favicon === undefined ? {} : { favicon }),
          ...(faviconDark === undefined ? {} : { faviconDark }),
        },
      };
}

/**
 * @summary Tells if a value has the form of the brand in a version record.
 * @description The paths go into the pages of the root, so only a file in `assets/brand/` is good.
 * @param {unknown} value The value.
 * @returns {boolean} `true` for a brand.
 * @internal
 */
export function isBrand(value: unknown): value is IBrandRecord {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { logo, logoDark, showsTitle, favicon, faviconDark } = value as Record<string, unknown>;
  const isSize = (size: unknown): boolean =>
    size === undefined || (typeof size === 'number' && size > 0);
  return (
    (showsTitle === undefined || typeof showsTitle === 'boolean') &&
    [logo, logoDark, favicon, faviconDark].every((each) => {
      const file = each as Partial<IBrandFile> | undefined;
      return (
        file === undefined ||
        (typeof file === 'object' &&
          file !== null &&
          /^assets\/brand\/[a-z-]+\.[a-z]+$/.test(String(file.path)) &&
          isSize(file.width) &&
          isSize(file.height))
      );
    })
  );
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

/**
 * @summary Writes the link with the logo and the title, at the start of the header.
 * @param {IBrandPlace} place The version whose images the page uses.
 * @param {string} title The title of the site.
 * @param {string} href The address of the overview, already escaped.
 * @param {(path: string) => string} url Makes the address of an output path from the page, already escaped.
 * @returns {string} The HTML.
 * @internal
 */
export function brandHtml(
  { folder, build, brand }: IBrandPlace,
  title: string,
  href: string,
  url: (path: string) => string,
): string {
  const image = (file: IBrandFile, theme: string): string =>
    // The title is the text of the link, so the image has no text of its own.
    `<img class="tdc-logo-image${theme}" src="${url(`${folder}/${file.path}`)}?v=${escapeUrl(build)}" alt=""${file.width === undefined ? '' : ` width="${file.width}"`}${file.height === undefined ? '' : ` height="${file.height}"`}>`;
  let logo: string;
  if (brand?.logo === undefined) {
    const initial = [...title.replace(/^[^\p{L}\p{N}]+/u, '')][0]?.toUpperCase() ?? 'A';
    logo = `<span class="tdc-logo" aria-hidden="true">${escapeHtml(initial)}</span>`;
  } else if (brand.logoDark === undefined) {
    logo = image(brand.logo, '');
  } else {
    logo = `${image(brand.logo, ' tdc-logo-light')}${image(brand.logoDark, ' tdc-logo-dark')}`;
  }
  const name = brand?.showsTitle === false ? 'tdc-visually-hidden' : 'tdc-brand-name';
  return `<a class="tdc-brand" href="${href}">${logo}<span class="${name}">${escapeHtml(title)}</span></a>`;
}

/**
 * @summary Returns the favicons of a version, for the head of a page.
 * @description
 * The light one is last, because a browser that does not read `media` takes the last one.
 * @param {IBrandPlace} place The version.
 * @returns {readonly IPageIcon[]} One icon, or one for each color scheme. Empty when the version has none.
 * @internal
 */
export function brandIcons({ folder, build, brand }: IBrandPlace): readonly IPageIcon[] {
  const iconOf = (file: IBrandFile): IPageIcon => {
    const extension = extname(file.path);
    const sizes =
      extension === '.svg'
        ? 'any'
        : file.width === undefined || file.height === undefined
          ? undefined
          : `${file.width}x${file.height}`;
    return {
      path: `${folder}/${file.path}`,
      build,
      type: TYPES[extension] ?? 'image/png',
      ...(sizes === undefined ? {} : { sizes }),
    };
  };
  if (brand?.favicon === undefined) {
    return [];
  }
  const light = iconOf(brand.favicon);
  return brand.faviconDark === undefined
    ? [light]
    : [
        { ...iconOf(brand.faviconDark), scheme: 'dark' },
        { ...light, scheme: 'light' },
      ];
}
