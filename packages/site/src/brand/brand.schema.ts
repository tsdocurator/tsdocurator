/**
 * @fileoverview
 * @summary The validators of the logo and the favicon.
 * @description
 * They have no I/O. A check that finds a problem says what to change.
 * @author MathAid
 */

import type { IBrandFile, IBrandRecord } from './brand.types.ts';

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
