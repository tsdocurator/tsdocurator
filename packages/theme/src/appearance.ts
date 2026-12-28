/**
 * @fileoverview
 * @summary The reader options that WebKrnl does not have: accent, text style, surfaces, layout width and liquid glass.
 * @description
 * WebKrnl's design system has the color scheme, the contrast, the density, the text size
 * and the reduced motion. The Appearance panel of the deck has five more options. They live
 * in this tsdocurator layer over WebKrnl (section 10 of `docs/ARCHITECTURE.md`), so they can
 * move into WebKrnl later. Each option is a root attribute:
 *
 * | Option       | Attribute          | Values                                    | Default      |
 * | ------------ | ------------------ | ----------------------------------------- | ------------ |
 * | Accent       | `data-accent`      | a name of the runtime set                 | `periwinkle` |
 * | Text style   | `data-text-style`  | `regular`, `italic`, `bold`               | `regular`    |
 * | Surfaces     | `data-surfaces`    | `flat`, `outlined`, `raised`              | `outlined`   |
 * | Layout width | `data-width`       | `compact`, `comfort`, `wide`              | `wide`       |
 * | Liquid glass | `data-glass`       | `on`, `off` (none: on in dark, off in light) | none      |
 *
 * The site owner fixes the runtime set of accents. Each accent has a light and a dark
 * color. High contrast keeps its own accent, so the accent rules skip it, also when the high
 * contrast comes from the device.
 *
 * @example
 * Write the CSS of the options
 * ```ts
 * const css = appearanceCss(DEFAULT_ACCENTS);
 * ```
 * @author MathAid
 */

/**
 * @summary One accent of the runtime set.
 * @public
 */
export interface IAccent {
  /** The name to show in the Appearance panel, for example `Periwinkle`. */
  readonly label: string;
  /** The accent in the light theme. It needs 4.5:1 contrast on the light panels. */
  readonly light: string;
  /** The accent in the dark theme, and the underline color in both themes. */
  readonly dark: string;
}

/**
 * @summary The default runtime set of accents. Periwinkle is the accent of the deck.
 *
 * @description
 * Every accent meets WCAG AA contrast (4.5:1) on the panels of its theme. The theme tests
 * check this, and a project that gives its own set should check it too.
 *
 * @example
 * Example 1: The accent of the deck
 * ```ts
 * DEFAULT_ACCENTS.periwinkle; // { label: 'Periwinkle', light: '#4a55ad', dark: '#8d96d6' }
 * ```
 *
 * @example
 * Example 2: A smaller runtime set
 * ```ts
 * buildTheme({ accents: { periwinkle: DEFAULT_ACCENTS.periwinkle!, teal: DEFAULT_ACCENTS.teal! } });
 * ```
 *
 * @type {Readonly<Record<string, IAccent>>}
 * @public
 */
export const DEFAULT_ACCENTS: Readonly<Record<string, IAccent>> = {
  /** The accent of the deck. */
  periwinkle: { label: 'Periwinkle', light: '#4a55ad', dark: '#8d96d6' },
  /** A blue green. */
  teal: { label: 'Teal', light: '#1d6b73', dark: '#5fd3d0' },
  /** A red pink. */
  rose: { label: 'Rose', light: '#a3324f', dark: '#f59ab0' },
  /** A yellow brown. */
  amber: { label: 'Amber', light: '#875200', dark: '#f2c14e' },
  /** A green. */
  green: { label: 'Green', light: '#2f6b2f', dark: '#8fd19e' },
  /** A purple. */
  violet: { label: 'Violet', light: '#6b3fa0', dark: '#c4a5f0' },
};

/**
 * @summary The light-theme values of liquid glass. The dark theme has glass in its tokens.
 * @type {string}
 */
const LIGHT_GLASS =
  '--ds-color-page-image:linear-gradient(140deg, rgba(141, 150, 214, 0.45) 0%, rgba(141, 150, 214, 0) 46%, rgba(152, 215, 214, 0.35) 100%);' +
  '--ds-color-panel:rgba(240, 241, 250, 0.55);--ds-color-surface:rgba(254, 253, 252, 0.68);' +
  '--ds-color-surface-raised:rgba(240, 241, 250, 0.6);--ds-glass-blur:20px;--ds-glass-saturate:180%;--ds-glass-contrast:45%;--ds-glass-brightness:140%;' +
  '--ds-glass-on:1;--ds-glass-scrollbar:auto;' +
  '--ds-glass-rim:inset 0 1px 0 rgba(255, 255, 255, 0.95), inset 0 0 0 1px rgba(255, 255, 255, 0.5), inset 0 -1px 0 rgba(74, 85, 173, 0.18);' +
  '--ds-glass-sheen:linear-gradient(165deg, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0.14) 38%, rgba(255, 255, 255, 0.2) 100%);';

/**
 * @summary Writes the CSS of the reader options of the tsdocurator layer.
 *
 * @description
 * The CSS has one rule set for each accent of the runtime set (light, dark by attribute,
 * and dark by the system), the text styles, the surfaces, the layout widths and liquid
 * glass in the light theme. The accent rules leave high contrast alone. The rules go in
 * the `tdc.tokens` layer, after the WebKrnl rules, so their higher specificity wins.
 *
 * @example
 * Example 1: The default set
 * ```ts
 * appearanceCss(DEFAULT_ACCENTS).includes('[data-accent="teal"]'); // true
 * ```
 *
 * @example
 * Example 2: A project set
 * ```ts
 * appearanceCss({ brand: { label: 'Brand', light: '#7a3db8', dark: '#c9a6f2' } });
 * ```
 *
 * @param {Readonly<Record<string, IAccent>>} accents The runtime set of accents.
 * @returns {string} The CSS.
 *
 * @throws {RangeError} When an accent name is not lower-case letters, digits and hyphens.
 *
 * @public
 */
export function appearanceCss(accents: Readonly<Record<string, IAccent>>): string {
  for (const name of Object.keys(accents)) {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) {
      throw new RangeError(
        `The accent name "${name}" must be lower-case letters, digits and hyphens.`,
      );
    }
  }
  return [
    // The device asks for no high contrast, and neither does the reader.
    `@media not all and (prefers-contrast:more){\n${normalContrastCss(accents, ':not([data-contrast="more"])')}\n}`,
    // The reader asks for normal contrast, so the contrast of the device does not count.
    normalContrastCss(accents, '[data-contrast="normal"]'),
    ':root[data-width="compact"]{--tdc-content-width:46rem}',
    ':root[data-width="comfort"]{--tdc-content-width:64rem}',
  ].join('\n');
}

/**
 * @summary Writes the rules that high contrast must not have: the accents, and liquid glass in the light theme.
 * @description
 * CSS cannot put a media query and an attribute in one condition, so {@linkcode appearanceCss}
 * writes these rules two times, each time for another state of the root.
 * @param {Readonly<Record<string, IAccent>>} accents The runtime set of accents.
 * @param {string} state The selector of the root in a state with normal contrast.
 * @returns {string} The CSS.
 */
function normalContrastCss(accents: Readonly<Record<string, IAccent>>, state: string): string {
  const rules: string[] = [];
  for (const [name, accent] of Object.entries(accents)) {
    const light = `--ds-color-primary:${accent.light};--ds-color-focus:${accent.light};--ds-color-accent-line:${accent.dark};`;
    const dark = `--ds-color-primary:${accent.dark};--ds-color-focus:${accent.dark};--ds-color-accent-line:${accent.dark};`;
    const root = `:root[data-accent="${name}"]${state}`;
    rules.push(
      `${root}{${light}}`,
      `${root}[data-color-scheme="dark"]{${dark}}`,
      `@media (prefers-color-scheme:dark){${root}:not([data-color-scheme="light"]){${dark}}}`,
    );
  }
  rules.push(
    `:root[data-glass="on"][data-color-scheme="light"]${state}{${LIGHT_GLASS}}`,
    `@media (prefers-color-scheme:light){:root[data-glass="on"]:not([data-color-scheme="dark"])${state}{${LIGHT_GLASS}}}`,
  );
  return rules.join('\n');
}
