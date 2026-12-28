/**
 * @fileoverview
 * @summary The I/O of the theme: it reads the component CSS of the package.
 * @description
 * The style sheet is a file of its own in `assets/css/`, so an editor and Prettier can read it.
 * @author MathAid
 */

import { readFileSync } from 'node:fs';

/**
 * @summary Reads the component CSS of the package.
 * @returns {string} The CSS, with its cascade layers.
 */
export function readComponentCss(): string {
  return readFileSync(new URL('../assets/css/theme.css', import.meta.url), 'utf8');
}
