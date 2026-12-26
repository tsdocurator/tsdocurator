/**
 * @fileoverview
 * @summary The adapter of the Design System of `@webkrnl/branding`: the token types and the three functions that the theme uses.
 * @description
 * The rest of the package imports WebKrnl only from here, so a change of WebKrnl touches one
 * file (A-37).
 *
 * ```text
 *   tokens.ts, build.ts --> webkrnl.ts --> @webkrnl/branding
 * ```
 *
 * @example
 * Write the CSS of a token set
 * ```ts
 * renderThemeCss({ base: { 'color.text': '#000' } });
 * ```
 * @author MathAid
 */

import { renderThemeScript, type ITokenSet } from '@webkrnl/branding';

export { checkTokens, renderThemeCss, type ITokenModes, type ITokenSet } from '@webkrnl/branding';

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
