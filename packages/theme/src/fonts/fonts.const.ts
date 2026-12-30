/**
 * @fileoverview
 * @summary The constants of the fonts.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IFontPackage } from './fonts.types.ts';

/**
 * @summary The folder of the fonts in the folder of a version.
 * @type {string}
 */
export const FONT_FOLDER = 'assets/fonts';

/**
 * @summary The packages with the three faces of the deck.
 * @description
 * JetBrains Mono is a variable font: one file has all weights. The theme uses it from 400 to 700.
 * @type {readonly IFontPackage[]}
 */
export const FONT_PACKAGES: readonly IFontPackage[] = Object.freeze([
  {
    name: '@fontsource/instrument-serif',
    family: 'Instrument Serif',
    sheets: ['index.css', '400-italic.css'],
  },
  {
    name: '@fontsource-variable/jetbrains-mono',
    family: 'JetBrains Mono',
    sheets: ['index.css', 'wght-italic.css'],
    weights: '400 700',
  },
  { name: '@fontsource/wire-one', family: 'Wire One', sheets: ['index.css'] },
]);
