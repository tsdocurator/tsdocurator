/**
 * @fileoverview
 * @summary The reader options that WebKrnl does not have: accent, text style, surfaces, layout width and liquid glass.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { LIGHT_GLASS } from './appearance.const.ts';
import type { IAccent } from './appearance.types.ts';

/**
 * @summary Writes the CSS of the reader options of the tsdocurator layer.
 *
 * @description
 * The CSS has rules for each accent of the runtime set (light, dark by attribute, and dark by the
 * system). It also has the text styles, the surfaces, the layout widths and liquid glass in the
 * light theme. The accent rules do not change high contrast. The rules are in the `tdc.tokens`
 * layer after the WebKrnl rules, and their higher specificity wins.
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
 * CSS cannot put a media query and an attribute in one condition. So {@linkcode appearanceCss}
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
