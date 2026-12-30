/**
 * @fileoverview
 * @summary The adapter of the Design System of `@webkrnl/branding`: the token types and the functions that the theme uses.
 * @description
 * The rest of the package imports WebKrnl only from here, so a change of WebKrnl touches one
 * module (A-37).
 *
 * ```text
 *   tokens/, theme.ts --> webkrnl/ --> @webkrnl/branding
 * ```
 *
 * @example
 * Write the CSS of a token set
 * ```ts
 * renderThemeCss({ base: { 'color.text': '#000' } });
 * ```
 * @author MathAid
 */

export {
  checkTokens,
  cssVar,
  renderThemeCss,
  renderThemeScriptBody,
  type ITokenModes,
  type ITokenSet,
} from './webkrnl.ts';
