/**
 * @fileoverview
 * @summary The public entry point of `@tsdocurator/theme`: the default design system of tsdocurator.
 * @description
 * The package has the tokens of the four themes (`tokens.json`) and the component CSS in layers. It
 * also has the fonts, and the icon map with the icons of `@jetbrains/icons`. A generator calls
 * {@linkcode buildTheme}, adds the files to the site, and copies the font files.
 *
 * @example
 * Add the theme to a site
 * ```ts
 * const theme = buildTheme();
 * for (const [path, content] of theme.files) files.set(path, content);
 * for (const [path, source] of theme.copies) copies.set(path, source);
 * ```
 * @author MathAid
 */

export { DEFAULT_ACCENTS, appearanceCss, type IAccent } from './appearance/index.ts';
export {
  APPEARANCE_STORAGE_KEY,
  GOOGLE_FONTS_HREF,
  ICON_NOTICE_STORAGE_KEY,
} from './theme.const.ts';
export { buildTheme } from './theme.ts';
export type { IBuiltTheme, IThemeOptions } from './theme.types.ts';
export {
  DEFAULT_ICONS,
  DEFAULT_ICON_SOURCE,
  IconError,
  PROJECT_ICON_SOURCE,
  buildIcons,
  type IBuiltIcons,
  type IIconEntry,
  type IIconOptions,
  type TIconErrorCode,
} from './icons/index.ts';
export { DOCS_TOKENS, glassCss } from './tokens/index.ts';
export type { ITokenModes, ITokenSet } from './webkrnl/index.ts';
