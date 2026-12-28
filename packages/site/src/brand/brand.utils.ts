/**
 * @fileoverview
 * @summary The helpers of the logo and the favicon.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import type { IBrandImage } from './brand.types.ts';

/**
 * @summary Reads the size of an image from the start of its file.
 * @param {string} extension The extension, in lower case.
 * @param {Buffer} data The file.
 * @returns {Pick<IBrandImage, 'width' | 'height'>} The size, or an empty object when the file does not say it.
 * @throws {TypeError} When the file is not an image of that type.
 */
export function sizeOf(extension: string, data: Buffer): Pick<IBrandImage, 'width' | 'height'> {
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
