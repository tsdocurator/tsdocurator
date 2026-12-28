/**
 * @fileoverview
 * @summary The design tokens of the default theme: the four themes of the design deck as one WebKrnl token set.
 * @description
 * The token set has the shape of `ITokenSet` from `@webkrnl/branding`, so WebKrnl
 * writes its CSS and its theme script, and the reader settings of milestone M5.4 change
 * the same attributes. Each token becomes a CSS custom property with the `--ds-` prefix,
 * for example `color.text` becomes `--ds-color-text`.
 *
 * | Deck theme              | Token mode     | Root attributes                                  |
 * | ----------------------- | -------------- | ------------------------------------------------ |
 * | light                   | `base`         | none, or `data-color-scheme="light"`             |
 * | dark with liquid glass  | `dark`         | `data-color-scheme="dark"`, or the system scheme |
 * | high contrast (light)   | `contrast`     | `data-contrast="more"`                           |
 * | high contrast (dark)    | `darkContrast` | both                                             |
 *
 * The token set has the names that WebKrnl components use (`color.surface`,
 * `color.primary` and others) and the names that the page CSS uses. Sizes are in `rem`,
 * so the text size setting and the large-screen scale change them all.
 *
 * The values are in `tokens.json` of the package, the file that section 10 of
 * `docs/ARCHITECTURE.md` names for a design system.
 *
 * Liquid glass is a tsdocurator extension. The dark mode makes the panels translucent and
 * sets `glass.blur`. Each panel color also has a `-solid` token, and
 * `data-glass="off"` uses the solid colors (see `glassCss`).
 *
 * @example
 * Read a token
 * ```ts
 * DOCS_TOKENS.modes?.dark?.['color.text']; // '#fefdfc'
 * ```
 * @author MathAid
 */

export { DOCS_TOKENS, glassCss } from './tokens.ts';
