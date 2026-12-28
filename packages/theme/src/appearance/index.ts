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

export { appearanceCss } from './appearance.ts';
export { DEFAULT_ACCENTS } from './appearance.const.ts';
export type { IAccent } from './appearance.types.ts';
