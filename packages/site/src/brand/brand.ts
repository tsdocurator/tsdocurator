/**
 * @fileoverview
 * @summary The logo and the favicon of a site: it reads the image files, names their copies in the version folder, and writes the HTML.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { readBytes } from '../site.io.ts';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';

import { escapeHtml, escapeUrl } from '../html/index.ts';
import type { IPageIcon } from '../page-writer/page-writer.types.ts';
import { TYPES } from './brand.const.ts';
import type {
  IBrandFile,
  IBrandImage,
  IBrandOptions,
  IBrandPlace,
  IBrandRecord,
} from './brand.types.ts';
import { sizeOf } from './brand.utils.ts';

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
  const data = readBytes(file);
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
