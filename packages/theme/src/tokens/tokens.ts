/**
 * @fileoverview
 * @summary The design tokens of the default theme: the four themes of the design deck as one WebKrnl token set.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { checkTokens, cssVar, type ITokenSet } from '../webkrnl/index.ts';
import { readTokenFile } from './tokens.io.ts';

/**
 * @summary The token set of the default theme, read from `tokens.json` of the package.
 *
 * @description
 * `base` is the light theme. `modes.dark` is the dark theme with liquid glass,
 * `modes.contrast` the light high-contrast theme and `modes.darkContrast` the dark
 * high-contrast theme. WebKrnl puts a mode over the base: the dark high-contrast mode
 * resets the glass and the gradient, because the dark mode sets them. The two high-contrast
 * modes have no shadows (Q-43): the borders show where a surface ends.
 *
 * The font stacks are the faces of the deck with fallbacks: Instrument Serif for headings,
 * Wire One for body text (R-29) and JetBrains Mono for code. Code colors are VS Code
 * Light+, SynthWave '84, and the two VS Code high-contrast themes.
 *
 * A project changes the look with its own token set, or with its own values for some tokens
 * (`theme.tokens` in the config). Token names follow the WebKrnl rule `group.name` in lower case.
 * The module checks the set with `checkTokens` when it loads.
 *
 * @example
 * Example 1: Write the CSS of the tokens
 * ```ts
 * renderThemeCss(DOCS_TOKENS);
 * ```
 *
 * @example
 * Example 2: Override the accent of a project
 * ```ts
 * const tokens = { ...DOCS_TOKENS, base: { ...DOCS_TOKENS.base, 'color.primary': '#7a3db8' } };
 * ```
 *
 * @type {ITokenSet}
 * @public
 */
export const DOCS_TOKENS: ITokenSet = readTokenFile();

checkTokens(DOCS_TOKENS);

/**
 * @summary Writes the CSS of the dark high-contrast theme for a device that asks for the theme, or for one half of it.
 *
 * @description
 * With the CSS of WebKrnl alone, a page has wrong colors in these states until the enhanced layer
 * starts. In two of them it has no rule. In all states with a dark device, it leaves the tokens that
 * only the light high-contrast theme changes, such as `color.danger`.
 *
 * | The reader chose | The device has                    |
 * | ---------------- | --------------------------------- |
 * | high contrast    | the dark scheme                   |
 * | the dark scheme  | high contrast                     |
 * | nothing          | the dark scheme and high contrast |
 *
 * @example
 * Add the rules after the WebKrnl CSS
 * ```ts
 * const css = `${renderThemeCss(tokens)}\n${darkContrastCss(tokens)}`;
 * ```
 *
 * @param {ITokenSet} tokens The token set.
 * @returns {string} The CSS, or `''` for a token set with no dark high-contrast theme.
 * @internal
 */
export function darkContrastCss(tokens: ITokenSet): string {
  const { dark, contrast, darkContrast } = tokens.modes ?? {};
  if (darkContrast === undefined) {
    return '';
  }
  // A token of the light high-contrast theme gets its value of the dark theme back.
  const values = [...new Set([...Object.keys(contrast ?? {}), ...Object.keys(darkContrast)])]
    .map((name) => `${cssVar(name)}:${darkContrast[name] ?? dark?.[name] ?? tokens.base[name]};`)
    .join('');
  return [
    `@media (prefers-color-scheme:dark){:root[data-contrast="more"]:not([data-color-scheme="light"]){${values}}}`,
    `@media (prefers-contrast:more){:root[data-color-scheme="dark"]:not([data-contrast="normal"]){${values}}}`,
    `@media (prefers-color-scheme:dark) and (prefers-contrast:more){:root:not([data-color-scheme="light"]):not([data-contrast="normal"]){${values}}}`,
  ].join('\n');
}

/**
 * @summary Writes the CSS of the liquid-glass extension: solid panels and no gradient when glass is off or not supported.
 *
 * @description
 * The panel tokens of the dark theme are translucent, and `glass.blur` blurs what is behind them.
 * This CSS gives the panel tokens the values of their `-solid` tokens, and sets the blur to zero.
 * It also removes the gradient of the page and the rim of the panels (Q-44). It does this when:
 *
 * - The root has `data-glass="off"`, the choice of the reader.
 * - The browser does not support `backdrop-filter`, so text stays readable (R-26).
 * - The browser shows forced colors, such as a contrast theme of Windows.
 * - The device asks for less transparency, and the reader did not turn the glass on.
 *
 * The rules do not name a theme, so they work in all four themes.
 *
 * @example
 * Example 1: Add the extension after the WebKrnl CSS
 * ```ts
 * const css = `${renderThemeCss(DOCS_TOKENS)}\n${glassCss()}`;
 * ```
 *
 * @example
 * Example 2: Turn glass off for one page
 * ```ts
 * document.documentElement.setAttribute('data-glass', 'off');
 * ```
 *
 * @returns {string} The CSS.
 *
 * @public
 */
export function glassCss(): string {
  const solid =
    '--ds-color-panel:var(--ds-color-panel-solid);--ds-color-surface:var(--ds-color-surface-solid);--ds-color-surface-raised:var(--ds-color-panel-solid);--ds-glass-blur:0px;--ds-glass-saturate:100%;--ds-glass-contrast:100%;--ds-glass-brightness:100%;' +
    '--ds-glass-on:0;--ds-glass-rim:0 0 #0000;--ds-glass-sheen:none;--ds-glass-scrollbar:thin;--ds-color-page-image:none;';
  // The id in `:not()` raises the specificity over the mode rules of WebKrnl, such as
  // `:root[data-color-scheme="dark"]`. The values point at the solid tokens of the mode in
  // use, so winning over every mode is safe.
  const root = ':root:not(#tdc-glass)';
  return [
    `${root}[data-glass="off"]{${solid}}`,
    `@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){${root}{${solid}}}`,
    `@media (forced-colors:active){${root}{${solid}}}`,
    `@media (prefers-reduced-transparency:reduce){${root}:not([data-glass="on"]){${solid}}}`,
  ].join('\n');
}
