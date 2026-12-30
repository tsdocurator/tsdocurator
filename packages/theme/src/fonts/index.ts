/**
 * @fileoverview
 * @summary The fonts of the default theme. A site serves them itself.
 * @description
 * The three faces of the deck come from npm packages with the SIL Open Font License. Each site gets a
 * copy of the files, so no page asks another server for them:
 *
 * ```text
 *   @fontsource/instrument-serif --------+                  +--> assets/css/site.css    the rules
 *   @fontsource-variable/jetbrains-mono -+--> buildFonts() -+--> assets/fonts/*.woff2   the files
 *   @fontsource/wire-one ----------------+                  +--> assets/fonts/*.txt     the licenses
 * ```
 *
 * The faces have no Arabic, Hebrew, Chinese, Japanese, Korean, Thai or Devanagari letters. A site in
 * one of these languages gets a font for them from Google Fonts, because the files are large.
 * @author MathAid
 */

export { FONT_FOLDER } from './fonts.const.ts';
export { buildFonts } from './fonts.ts';
export type { IBuiltFonts } from './fonts.types.ts';
