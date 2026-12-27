/**
 * @fileoverview
 * @summary Makes the files of the design system of a site: the style sheet, the theme script, the icons and the font link.
 * @description
 * {@linkcode buildTheme} returns everything that a generator needs from the theme:
 *
 * ```text
 *   tokens.json --renderThemeCss--> layer tdc.tokens --+
 *   glass extension -----------------------------------+--> assets/css/site.css
 *   icon classes (buildIcons) -------------------------+
 *   assets/css/theme.css (components, layered) --------+
 *
 *   renderThemeScript + tsdocurator extension --> assets/js/theme.js (before first paint)
 *   icons --> assets/icons/<name>.svg, map.json, license
 * ```
 *
 * The theme script is the WebKrnl script, so the reader settings of milestone M5.4
 * (`@webkrnl/branding`, storage key `platform:theme`) set the same attributes. The
 * tsdocurator part marks pages that come from disk (`data-file`), reads the liquid-glass
 * choice and the closed icon notice.
 *
 * @example
 * Make the theme files
 * ```ts
 * const theme = buildTheme();
 * theme.files.get('assets/css/site.css');
 * ```
 * @author MathAid
 */

import { readFileSync } from 'node:fs';

import { DEFAULT_ACCENTS, appearanceCss, type IAccent } from './appearance.ts';
import { buildIcons, type IIconOptions } from './icons.ts';
import { DOCS_TOKENS, glassCss } from './tokens.ts';
import { checkTokens, renderThemeCss, renderThemeScriptBody, type ITokenSet } from './webkrnl.ts';

/**
 * @summary The Google Fonts style sheet of the three faces of the deck.
 * @type {string}
 * @public
 */
export const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:ital,wght@0,400;0,500;0,700;1,400&family=Wire+One&display=swap';

/**
 * @summary The storage key of the tsdocurator appearance choices that WebKrnl does not have.
 * @type {string}
 * @public
 */
export const APPEARANCE_STORAGE_KEY = 'tdc:appearance';

/**
 * @summary The storage key that records a closed icon notice.
 * @type {string}
 * @public
 */
export const ICON_NOTICE_STORAGE_KEY = 'tdc:notice:icons';

/**
 * @summary The options of {@linkcode buildTheme}.
 * @public
 */
export interface IThemeOptions extends IIconOptions {
  /** The token set. Default: the token set of the deck. */
  readonly tokens?: ITokenSet;
  /** The URL of a font style sheet, or `false` for no font link (system fonts or local faces in the CSS). Default: Google Fonts. */
  readonly fonts?: string | false;
  /** Extra CSS to add after the theme, with no layer, so it wins over the theme. */
  readonly css?: string;
  /** The runtime set of accents that a reader can pick. Default: {@linkcode DEFAULT_ACCENTS}. */
  readonly accents?: Readonly<Record<string, IAccent>>;
}

/**
 * @summary The design-system files of a site.
 * @public
 */
export interface IBuiltTheme {
  /** The files, by path in the folder of the version. */
  readonly files: ReadonlyMap<string, string>;
  /** The URL of the font style sheet, or `undefined` for none. */
  readonly fontsHref?: string;
  /** `true` while any icon comes from `@jetbrains/icons`: pages show the icon notice. */
  readonly iconNotice: boolean;
  /** The warnings that the build prints. */
  readonly warnings: readonly string[];
  /** The runtime set of accents, for the Appearance panel. */
  readonly accents: Readonly<Record<string, IAccent>>;
}

/**
 * @summary The order of the cascade layers of the site style sheet. The component CSS repeats it.
 * @type {string}
 */
const LAYER_ORDER =
  '@layer tdc.reset, tdc.tokens, tdc.base, tdc.layout, tdc.components, tdc.responsive;';

/**
 * @summary The tsdocurator part of the theme script.
 * @type {string}
 */
/**
 * @summary Writes the tsdocurator part of the theme script.
 * @description
 * The script marks pages from disk (`data-file`), applies the saved options of the tsdocurator
 * layer as root attributes before the first paint, and records the closed icon notice. It
 * also puts the font-size tokens in `window.__TDC__.fontTokens`, so the Appearance panel can
 * change the text size at once, as the WebKrnl script does at load.
 *
 * A site can have a favicon for each color scheme, and the favicon follows the theme of the page
 * (Q-38), also when the reader changes it. A reader who did not choose a theme has the one of the
 * system. `window.__TDC__.icons` keeps only the link that fits. The `media` of the links is for a
 * browser with no script, where the page always has the theme of the system.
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
(function(){var r=document.documentElement,q=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)'),links=[],shown;
function show(){var t=r.getAttribute('data-color-scheme'),s=t==='dark'||t!=='light'&&q&&q.matches?'dark':'light',l=links.filter(function(l){return l.getAttribute('data-scheme')===s;})[0]||links[0];if(l===shown)return;links.forEach(function(l){l.remove();});shown=l;l.removeAttribute('media');document.head.appendChild(l);}
window.__TDC__.icons=function(list){links.forEach(function(l){l.remove();});shown=undefined;links=[].slice.call(list);if(links.length)show();};
function change(){if(links.length)show();}
if(q&&q.addEventListener)q.addEventListener('change',change);
new MutationObserver(change).observe(r,{attributes:true,attributeFilter:['data-color-scheme']});
window.__TDC__.icons(document.querySelectorAll('link[rel="icon"][data-scheme]'));})();
`;
}

/**
 * @summary Makes the design-system files of a site.
 *
 * @description
 * The function checks the token set, writes the CSS of the tokens with WebKrnl's
 * `renderThemeCss` into the `tdc.tokens` layer, adds the liquid-glass extension, the icon
 * classes and the component CSS of the package, and puts it all in one file,
 * `assets/css/site.css`, so a page needs one request. It writes the theme script with
 * WebKrnl's `renderThemeScript` and the tsdocurator extension to `assets/js/theme.js`, and the
 * icon files with `buildIcons`.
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
 * Example 2: Self-hosted fonts and a project icon set
 * ```ts
 * buildTheme({ fonts: false, icons: 'design/icons', css: "@font-face{font-family:'Wire One';src:url(...)}" });
 * ```
 *
 * @param {IThemeOptions} [options] The theme options.
 * @returns {IBuiltTheme} The files, the font link, the notice flag and the warnings.
 *
 * @throws {RangeError} When the token set breaks the WebKrnl naming rules.
 * @throws {Error} When an icon option names a missing or unknown icon.
 *
 * @public
 */
export function buildTheme(options: IThemeOptions = {}): IBuiltTheme {
  const tokens = options.tokens ?? DOCS_TOKENS;
  const accents = options.accents ?? DEFAULT_ACCENTS;
  checkTokens(tokens);
  const icons = buildIcons(options);
  const components = readFileSync(new URL('../assets/css/theme.css', import.meta.url), 'utf8');
  const iconCss = icons.files.get('assets/css/icons.css') ?? '';
  const css = [
    '/* Made by tsdocurator from the design system. Edit the tokens or add a project style sheet. */',
    // The order of the layers must come before the first layer block.
    LAYER_ORDER,
    `@layer tdc.tokens {\n${renderThemeCss(tokens)}\n${glassCss()}\n${appearanceCss(accents)}\n}`,
    `@layer tdc.components {\n${iconCss}}`,
    components,
    options.css ?? '',
  ].join('\n');
  const script = renderThemeScriptBody(tokens);
  const files = new Map<string, string>();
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
  const fontsHref = options.fonts === undefined ? GOOGLE_FONTS_HREF : options.fonts || undefined;
  const warnings =
    icons.defaultNames.length === 0
      ? []
      : [
          `${icons.defaultNames.length} icons come from @jetbrains/icons. The icons belong to their owners: do not use them in licensed designs or claim them as your IP. Replace them with the "icons" or "iconOverrides" option, or edit <version>/assets/icons/ in the site.`,
        ];
  return {
    files,
    ...(fontsHref === undefined ? {} : { fontsHref }),
    iconNotice: icons.defaultNames.length > 0,
    accents,
    warnings,
  };
}
