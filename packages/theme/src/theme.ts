/**
 * @fileoverview
 * @summary Makes the files of the design system of a site: the style sheet, the theme script, the icons and the fonts.
 * @description
 * {@linkcode buildTheme} returns everything that a generator needs from the theme:
 *
 * ```text
 *   tokens.json --renderThemeCss--> layer tdc.tokens --+
 *   glass extension -----------------------------------+--> assets/css/site.css
 *   icon classes (buildIcons) -------------------------+
 *   assets/css/theme.css (components, layered) --------+
 *   font rules (buildFonts) ---------------------------+
 *
 *   renderThemeScript + tsdocurator extension --> assets/js/theme.js (before first paint)
 *   icons --> assets/icons/<name>.svg, map.json, license
 *   fonts --> assets/fonts/<name>.woff2, licenses
 * ```
 *
 * The theme script is the WebKrnl script, so the settings of the reader (`@webkrnl/branding`,
 * storage key `platform:theme`) set the same attributes. The tsdocurator part marks pages that come
 * from disk (`data-file`). It also reads the choice of liquid glass and the closed icon notice.
 *
 * @example
 * Make the theme files
 * ```ts
 * const theme = buildTheme();
 * theme.files.get('assets/css/site.css');
 * ```
 * @author MathAid
 */

import { appearanceCss, DEFAULT_ACCENTS } from './appearance/index.ts';
import { buildFonts } from './fonts/index.ts';
import { buildIcons } from './icons/index.ts';
import { APPEARANCE_STORAGE_KEY, ICON_NOTICE_STORAGE_KEY, LAYER_ORDER } from './theme.const.ts';
import { readComponentCss } from './theme.io.ts';
import type { IBuiltTheme, IThemeOptions } from './theme.types.ts';
import { darkContrastCss, DOCS_TOKENS, glassCss } from './tokens/index.ts';
import { checkTokens, renderThemeCss, renderThemeScriptBody } from './webkrnl/index.ts';

/**
 * @summary Writes the tsdocurator part of the theme script.
 * @description
 * The script marks pages from disk (`data-file`), and records the closed icon notice. Before the
 * first paint, it applies the saved options of the tsdocurator layer as root attributes. It also
 * puts the font-size tokens in `window.__TDC__.fontTokens`, so the Appearance panel can change the
 * text size at once.
 *
 * A site can have a favicon for each color scheme, and the favicon follows the system (Q-38). The
 * tab of the browser has the colors of the system, so the theme that the reader chooses for the
 * pages does not count. Not every browser reads `media` on the link of an icon. So
 * `window.__TDC__.icons` keeps only the link that fits, and changes it with the system.
 * @param {Readonly<Record<string, string>>} fontTokens The font-size tokens, by token name.
 * @returns {string} The script.
 */
function extensionScript(fontTokens: Readonly<Record<string, string>>): string {
  // Each saved value must match its pattern, so stored text cannot become another attribute.
  const options = {
    glass: '^(on|off)$',
    textStyle: '^(regular|italic|bold)$',
    accent: '^[a-z][a-z0-9-]*$',
    surfaces: '^(flat|outlined|raised)$',
    width: '^(compact|comfort|wide)$',
  };
  const attributes = {
    glass: 'data-glass',
    textStyle: 'data-text-style',
    accent: 'data-accent',
    surfaces: 'data-surfaces',
    width: 'data-width',
  };
  return `(function(){var r=document.documentElement;
(window.__TDC__=window.__TDC__||{}).fontTokens=${JSON.stringify(fontTokens)};
if(location.protocol==='file:')r.setAttribute('data-file','');
try{var a=JSON.parse(localStorage.getItem(${JSON.stringify(APPEARANCE_STORAGE_KEY)})||'{}'),o=${JSON.stringify(options)},n=${JSON.stringify(attributes)};
for(var k in o){if(typeof a[k]==='string'&&new RegExp(o[k]).test(a[k]))r.setAttribute(n[k],a[k]);}
if(localStorage.getItem(${JSON.stringify(ICON_NOTICE_STORAGE_KEY)})==='closed')r.setAttribute('data-icons-notice','closed');
}catch(e){}})();
(function(){var q=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)'),links=[],shown;
function show(){var s=q&&q.matches?'dark':'light',l=links.filter(function(l){return l.getAttribute('data-scheme')===s;})[0]||links[0];if(l===shown)return;links.forEach(function(l){l.remove();});shown=l;l.removeAttribute('media');document.head.appendChild(l);}
window.__TDC__.icons=function(list){links.forEach(function(l){l.remove();});shown=undefined;links=[].slice.call(list);if(links.length)show();};
function change(){if(links.length)show();}
if(q&&q.addEventListener)q.addEventListener('change',change);
window.__TDC__.icons(document.querySelectorAll('link[rel="icon"][data-scheme]'));})();
`;
}

/**
 * @summary Makes the design-system files of a site.
 *
 * @description
 * The function checks the token set, and writes the CSS of the tokens into the `tdc.tokens` layer
 * with `renderThemeCss` of WebKrnl. It adds the rules of liquid glass, the icon classes and the
 * component CSS of the package. All of it is in one file, `assets/css/site.css`, so a page needs
 * one request. The script `assets/js/theme.js` comes from `renderThemeScript` of WebKrnl and the
 * tsdocurator extension. `buildIcons` makes the icon files.
 *
 * With no `fonts` option, the site serves the fonts itself (Q-58). The style sheet has the rules, and
 * `copies` names the font files. The caller must copy them.
 *
 * While any icon comes from `@jetbrains/icons`, `iconNotice` is `true` and `warnings` has
 * the build warning of R-25.
 *
 * @example
 * Example 1: The default theme
 * ```ts
 * const theme = buildTheme();
 * theme.iconNotice; // true
 * ```
 *
 * @example
 * Example 2: Fonts of the project and a project icon set
 * ```ts
 * buildTheme({ fonts: false, icons: 'design/icons', css: "@font-face{font-family:'Wire One';src:url(...)}" });
 * ```
 *
 * @param {IThemeOptions} [options] The theme options.
 * @returns {IBuiltTheme} The files, the fonts, the notice flag and the warnings.
 *
 * @throws {RangeError} When the token set breaks the WebKrnl naming rules.
 * @throws {IconError} When an icon option names a missing or unknown icon.
 *
 * @public
 */
export function buildTheme(options: IThemeOptions = {}): IBuiltTheme {
  const tokens = options.tokens ?? DOCS_TOKENS;
  const accents = options.accents ?? DEFAULT_ACCENTS;
  checkTokens(tokens);
  const icons = buildIcons(options);
  const components = readComponentCss();
  const fonts = options.fonts === undefined ? buildFonts() : undefined;
  const iconCss = icons.files.get('assets/css/icons.css') ?? '';
  const css = [
    '/* Made by tsdocurator from the design system. Edit the tokens or add a project style sheet. */',
    // The order of the layers must come before the first layer block.
    LAYER_ORDER,
    ...(fonts === undefined ? [] : [fonts.css]),
    `@layer tdc.tokens {\n${renderThemeCss(tokens)}\n${darkContrastCss(tokens)}\n${glassCss()}\n${appearanceCss(accents)}\n}`,
    `@layer tdc.components {\n${iconCss}}`,
    components,
    options.css ?? '',
  ].join('\n');
  const script = renderThemeScriptBody(tokens);
  const files = new Map<string, string>(fonts?.files);
  for (const [path, content] of icons.files) {
    if (path !== 'assets/css/icons.css') {
      files.set(path, content);
    }
  }
  files.set('assets/css/site.css', `${css.trimEnd()}\n`);
  const fontTokens = Object.fromEntries(
    Object.entries(tokens.base).filter(([name]) => name.startsWith('font.size.')),
  );
  files.set('assets/js/theme.js', `${script}\n${extensionScript(fontTokens)}`);
  const warnings =
    icons.defaultNames.length === 0
      ? []
      : [
          `${icons.defaultNames.length} icons come from @jetbrains/icons. The icons belong to their owners: do not use them in licensed designs or claim them as your IP. Replace them with the "icons" or "iconOverrides" option, or edit <version>/assets/icons/ in the site.`,
        ];
  return {
    files,
    copies: fonts?.copies ?? new Map(),
    hasFonts: fonts !== undefined,
    ...(options.fonts ? { fontsHref: options.fonts } : {}),
    iconNotice: icons.defaultNames.length > 0,
    accents,
    warnings,
  };
}
