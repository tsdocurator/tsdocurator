/**
 * @fileoverview
 * @summary The constants of the reader options.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { IAccent } from './appearance.types.ts';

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
export const DEFAULT_ACCENTS: Readonly<Record<string, IAccent>> = Object.freeze({
  /** The accent of the deck. */
  periwinkle: Object.freeze({ label: 'Periwinkle', light: '#4a55ad', dark: '#8d96d6' }),
  /** A blue green. */
  teal: Object.freeze({ label: 'Teal', light: '#1d6b73', dark: '#5fd3d0' }),
  /** A red pink. */
  rose: Object.freeze({ label: 'Rose', light: '#a3324f', dark: '#f59ab0' }),
  /** A yellow brown. */
  amber: Object.freeze({ label: 'Amber', light: '#875200', dark: '#f2c14e' }),
  /** A green. */
  green: Object.freeze({ label: 'Green', light: '#2f6b2f', dark: '#8fd19e' }),
  /** A purple. */
  violet: Object.freeze({ label: 'Violet', light: '#6b3fa0', dark: '#c4a5f0' }),
});

/**
 * @summary The light-theme values of liquid glass. The dark theme has glass in its tokens.
 * @type {string}
 */
export const LIGHT_GLASS =
  '--ds-color-page-image:linear-gradient(140deg, rgba(141, 150, 214, 0.45) 0%, rgba(141, 150, 214, 0) 46%, rgba(152, 215, 214, 0.35) 100%);' +
  '--ds-color-panel:rgba(240, 241, 250, 0.55);--ds-color-surface:rgba(254, 253, 252, 0.68);' +
  '--ds-color-surface-raised:rgba(240, 241, 250, 0.6);--ds-glass-blur:20px;--ds-glass-saturate:180%;--ds-glass-contrast:45%;--ds-glass-brightness:140%;' +
  '--ds-glass-on:1;--ds-glass-scrollbar:auto;' +
  '--ds-glass-rim:inset 0 1px 0 rgba(255, 255, 255, 0.95), inset 0 0 0 1px rgba(255, 255, 255, 0.5), inset 0 -1px 0 rgba(74, 85, 173, 0.18);' +
  '--ds-glass-sheen:linear-gradient(165deg, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0.14) 38%, rgba(255, 255, 255, 0.2) 100%);';
