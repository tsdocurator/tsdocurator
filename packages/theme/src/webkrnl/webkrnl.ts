/**
 * @fileoverview
 * @summary The adapter of the Design System of `@webkrnl/branding`: the token types and the functions that the theme uses.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { renderThemeScript, type ITokenSet } from '@webkrnl/branding';

export {
  checkTokens,
  cssVar,
  renderThemeCss,
  type ITokenModes,
  type ITokenSet,
} from '@webkrnl/branding';

/**
 * @summary Writes the WebKrnl script that applies the saved theme before the first paint.
 * @param {ITokenSet} tokens The token set, to scale the font sizes.
 * @returns {string} The script, with no `<script>` element around it.
 * @public
 */
export function renderThemeScriptBody(tokens: ITokenSet): string {
  return renderThemeScript(tokens)
    .replace(/^<script[^>]*>/, '')
    .replace(/<\/script>$/, '');
}
