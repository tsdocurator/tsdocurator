# @tsdocurator/theme

> **Status: milestone M12.**

This package is the default design system of tsdocurator: the design tokens of four themes, the CSS, the fonts and the icons. It makes files, and `@tsdocurator/site` puts them in each version of a site.

To change your first color, see [Get started](getting-started.md).

## The four themes

A reader picks light or dark, and normal or high contrast. The token set has values for each:

| Values               | Theme                        | Name in the config |
| -------------------- | ---------------------------- | ------------------ |
| `base`               | Light, and all shared values | `base`             |
| `modes.dark`         | Dark, with liquid glass      | `dark`             |
| `modes.contrast`     | Light with high contrast     | `contrast`         |
| `modes.darkContrast` | Dark with high contrast      | `darkContrast`     |

A mode has only the tokens that change. A token has a dotted name, such as `color.primary`. In CSS, it is `var(--ds-color-primary)`. The tokens use the `TokenSet` of `@webkrnl/branding` (P-005).

## Build the files

```ts
import { buildTheme } from '@tsdocurator/theme';

const { files, fontsHref, iconNotice, warnings } = buildTheme({
  css: '.tdc-footer { text-align: center; }',
});
```

| Option          | Default            | Does                                                                  |
| --------------- | ------------------ | --------------------------------------------------------------------- |
| `tokens`        | `DOCS_TOKENS`      | The token set.                                                        |
| `fonts`         | Google Fonts       | The address of a font style sheet, or `false` for no link.            |
| `css`           | none               | CSS after the theme. It is in no layer, so its rules win.             |
| `accents`       | `DEFAULT_ACCENTS`  | The accents that a reader can pick.                                   |
| `icons`         | `@jetbrains/icons` | A folder with one `<name>.svg` for each name. It replaces every icon. |
| `iconOverrides` | none               | An SVG file for single icons.                                         |

The [config file](../../docs/CONFIG.md#options) has the same options under `theme`.

## The CSS

`assets/css/theme.css` has cascade layers, in this order: `tdc.reset`, `tdc.tokens`, `tdc.base`, `tdc.layout`, `tdc.components` and `tdc.responsive`. Liquid glass is an option of the reader. It is off in high contrast. Only the glass has the gradient `color.page-image`. In your own CSS, use `backdrop-filter: var(--tdc-glass)` for the glass, and `var(--ds-glass-on)` (0 or 1) to know if it is on.

## The icons

The default icons come from `@jetbrains/icons`. **They belong to their owners.** Do not use them in licensed designs, and do not claim them as your own. A site with these icons shows a notice, which the reader can close (Q-22).
