/**
 * @fileoverview
 * @summary Makes the font rules of the default theme, and lists the font files of a site.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join } from 'node:path';

import { FONT_FOLDER, FONT_PACKAGES } from './fonts.const.ts';
import { fontFolder, readFontText, readFontVersion } from './fonts.io.ts';
import type { IBuiltFonts } from './fonts.types.ts';

/**
 * @summary Makes the font rules of the default theme, and lists the files that they need.
 *
 * @description
 * The style sheets of the packages have one rule for each script, such as Latin or Greek. The
 * function keeps the scripts, so a browser loads only the files with the letters of a page. It
 * changes three things. The family gets the name that the tokens use. The address leads to
 * `assets/fonts`. Only WOFF2 stays, because every browser that the site supports reads it.
 *
 * An address ends with the version of the package. So a server can tell a browser to keep the file,
 * and a new version of the font has another address.
 *
 * @returns {IBuiltFonts} The rules, the licenses and the font files.
 */
export function buildFonts(): IBuiltFonts {
  const files = new Map<string, string>();
  const copies = new Map<string, string>();
  const rules: string[] = [];
  for (const { name, family, sheets, weights } of FONT_PACKAGES) {
    const folder = fontFolder(name);
    const version = readFontVersion(folder);
    const css = sheets.map((sheet) => readFontText(folder, sheet)).join('\n');
    for (const [, rule = ''] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
      const valueOf = (property: string): string =>
        new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(rule)?.[1]?.trim() ?? '';
      const [, file = ''] = /url\(\.\/files\/([\w-]+\.woff2)\)/.exec(rule) ?? [];
      copies.set(`${FONT_FOLDER}/${file}`, join(folder, 'files', file));
      rules.push(
        `@font-face{font-family:'${family}';font-style:${valueOf('font-style')};font-weight:${weights ?? valueOf('font-weight')};font-display:swap;src:url(../fonts/${file}?v=${version}) format('woff2');unicode-range:${valueOf('unicode-range')}}`,
      );
    }
    // The license of the fonts asks for a copy of its text with the files.
    files.set(
      `${FONT_FOLDER}/${family.toLowerCase().replaceAll(' ', '-')}-license.txt`,
      readFontText(folder, 'LICENSE'),
    );
  }
  return { css: rules.join('\n'), files, copies };
}
