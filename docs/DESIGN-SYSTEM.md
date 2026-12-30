# Make your own design system

A site of tsdocurator gets its look from a set of design tokens: 113 names with a value each, such as `color.primary`. You change the look with new values. You can do this in the config, in code, or in CSS.

- [Choose a way](#choose-a-way)
- [The four themes](#the-four-themes)
- [Use the config](#use-the-config)
- [Use code](#use-code)
- [Use CSS](#use-css)
- [Look at the result](#look-at-the-result)
- [All tokens](#all-tokens)
- [What a token does not change](#what-a-token-does-not-change)

## Choose a way

| Way                           | Use it to                                                                  | Where                                            |
| ----------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------ |
| [The config](#use-the-config) | Change colors, sizes, fonts, accents, icons and the logo                   | `theme` and `site` in `tsdocurator.config.yaml`  |
| [Code](#use-code)             | Calculate the values, share them with your product, or add your own tokens | `tsdocurator.config.ts`, or `@tsdocurator/theme` |
| [CSS](#use-css)               | Change one part of the page, or add something that has no token            | The file that `theme.css` names                  |

Start with the config. It is enough for most projects, and it works for a static site and for a [framework project](../howto.md#make-your-own-app-for-the-docs). You can use all three ways together.

## The four themes

A reader can choose light or dark, and normal or high contrast. So a color has four values:

| Theme              | Key in the config | A token with no value here gets  |
| ------------------ | ----------------- | -------------------------------- |
| Light              | `base`            | The default value                |
| Dark               | `dark`            | The value of `base`              |
| High contrast      | `contrast`        | The value of `base`              |
| Dark high contrast | `darkContrast`    | The value of `dark`, then `base` |

The default set has its own values for almost each color in all four themes. So a new color in `base` does not change the dark theme. Set the color in `dark` too.

A size or a font has one value, in `base`. All four themes use it.

## Use the config

This example gives a project with the name Strata a purple look. Copy it, and change the values:

```yaml
title: Strata
theme:
  tokens:
    base:
      # The page and its parts
      color.page: '#ece6f5'
      color.surface: '#ffffff'
      color.surface-solid: '#ffffff'
      color.surface-raised: '#f7f3fc'
      color.panel: '#f7f3fc'
      color.panel-solid: '#f7f3fc'
      # The text and the lines
      color.text: '#2a1647'
      color.text-muted: '#5d4a7a'
      color.meta: '#2a1647'
      color.border: 'rgba(42, 22, 71, 0.2)'
      color.border-strong: '#2a1647'
      # The accent
      color.primary: '#7a3db8'
      color.on-primary: '#ffffff'
      color.accent-line: '#c9a6f2'
      color.focus: '#7a3db8'
      color.logo: '#7a3db8'
      color.on-logo: '#ffffff'
      # The font Inter is not as thin as the default font
      font.size.prose: 1.0625rem
      font.size.label: 1rem
      font.size.small: 0.9375rem
      font.weight.prose: '400'
      font.tracking.prose: '0'
      text.opacity.prose: '1'
      # The shape
      radius.card: 0.25rem
    dark:
      color.page: '#1d1030'
      color.page-image: >-
        linear-gradient(140deg, rgba(201, 166, 242, 0.3), rgba(201, 166, 242, 0) 46%,
        rgba(122, 61, 184, 0.35))
      color.surface: 'rgba(24, 13, 41, 0.62)'
      color.surface-solid: '#180d29'
      color.surface-raised: 'rgba(45, 27, 71, 0.55)'
      color.panel: 'rgba(45, 27, 71, 0.5)'
      color.panel-solid: '#2d1b47'
      color.text: '#fbf8ff'
      color.text-muted: '#d9c8ef'
      color.meta: '#d9c8ef'
      color.border: 'rgba(217, 200, 239, 0.22)'
      color.border-strong: '#fbf8ff'
      color.primary: '#c9a6f2'
      color.on-primary: '#180d29'
      color.accent-line: '#c9a6f2'
      color.focus: '#c9a6f2'
      color.logo: '#c9a6f2'
      color.on-logo: '#180d29'
  accents:
    strata: { label: Strata, light: '#7a3db8', dark: '#c9a6f2' }
    teal: { label: Teal, light: '#1d6b73', dark: '#5fd3d0' }
  fonts:
    stylesheet: https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=JetBrains+Mono&display=swap
    heading: Inter, system-ui, sans-serif
    body: Inter, system-ui, sans-serif
    code: "'JetBrains Mono', monospace"
  css: brand/docs.css
```

The last line names a file of your own. [Use CSS](#use-css) shows what can be in it. Remove the line when you have no such file, because a build stops at a file that it cannot find.

### 1. Change the colors

1. Write the colors of the light theme in `theme.tokens.base`.
2. Write the same names with the dark colors in `theme.tokens.dark`.
3. When you want your own high contrast, write `contrast` and `darkContrast` too. The default values are near to black and white.

Put a color between quotes, because `#` starts a comment in YAML. Each value is a string, so a number needs quotes too: `font.weight.prose: '400'`.

**The names with `-solid` are for a page with no glass.** The dark theme has liquid glass from the start, so its `color.panel` and `color.surface` let light through. A reader can turn the glass off, and then the page uses `color.panel-solid` and `color.surface-solid`. Set both. `color.surface-raised` then gets the color of `color.panel-solid`.

A name that the theme does not have stops the build:

```text
/theme/tokens/base: the theme has no token "color.brand"
```

### 2. Change the accents

`theme.accents` is the list of colors that a reader can choose for the accent. **Always change it together with `color.primary`.** An accent has its own colors, and they win over your tokens when the browser of the reader has a saved accent. Your list takes the place of the six default accents.

1. Give the first accent the colors of your brand. The panel shows the first one as the default.
2. Write the `light` color as in `color.primary` of `base`.
3. Write the `dark` color as in `color.primary` of `dark`.

An accent changes `color.primary`, `color.focus` and `color.accent-line`. It changes nothing in high contrast.

### 3. Change the fonts

1. Write the address of the font style sheet in `theme.fonts.stylesheet`. The site then has no copy of the default fonts. With `false`, it has no fonts of its own, and it loads none from another server.
2. Write the families in `heading`, `body` and `code`. End each list with a general family, such as `sans-serif`.
3. Set the four tokens of the body text again: `font.size.prose`, `font.weight.prose`, `font.tracking.prose` and `text.opacity.prose`.

The third step is necessary, because the default font Wire One is thin. Its text is large, heavy and spaced, and most other fonts look wrong with these values.

For a font from your own files, use `stylesheet: false`, and write the `@font-face` rules in the file of `theme.css`.

### 4. Change the icons and the logo

- **One icon:** `theme.iconOverrides`, with the name of the icon and an SVG file.
- **All icons:** `theme.icons`, a folder with one `<name>.svg` for each name. The notice about the owners of the default icons then goes away.
- **The logo and the favicon:** `site.logo` and `site.favicon`. [Logo and favicon](CONFIG.md#logo-and-favicon) has the rules.

A built site has the list of all icon names in `<version>/assets/icons/map.json`. The page gives an icon the color of the text beside it, so draw each icon in one color.

## Use code

### A config in TypeScript

With `tsdocurator.config.ts`, you can calculate the values, or import them from the code of your product:

```ts
import { defineConfig } from '@tsdocurator/cli';

/** The brand color for the light and for the dark theme. */
const brand = { light: '#7a3db8', dark: '#c9a6f2' };

/** The tokens that have the brand color. */
const branded = ['color.primary', 'color.focus', 'color.logo'];

/** Gives one color to each of these tokens. */
const inColor = (color: string) => Object.fromEntries(branded.map((name) => [name, color]));

export default defineConfig({
  title: 'Strata',
  theme: {
    tokens: {
      base: { ...inColor(brand.light), 'color.accent-line': brand.dark },
      dark: { ...inColor(brand.dark), 'color.accent-line': brand.dark },
    },
    accents: { strata: { label: 'Strata', ...brand } },
  },
});
```

### A script with your own tokens

`buildTheme` of [`@tsdocurator/theme`](../packages/theme/README.md) makes the files of the design system. Use it to have the same look in another tool. A token set in code can also have new names. The config cannot have them.

```ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { buildTheme, DOCS_TOKENS, type ITokenSet } from '@tsdocurator/theme';

const tokens: ITokenSet = {
  base: { ...DOCS_TOKENS.base, 'color.primary': '#7a3db8', 'strata.wave': '#c9a6f2' },
  modes: {
    ...DOCS_TOKENS.modes,
    dark: { ...DOCS_TOKENS.modes?.dark, 'color.primary': '#c9a6f2', 'strata.wave': '#7a3db8' },
  },
};

const { files } = buildTheme({
  tokens,
  accents: { strata: { label: 'Strata', light: '#7a3db8', dark: '#c9a6f2' } },
  css: '.tdc-title { border-block-end: 4px solid var(--ds-strata-wave); }',
});

for (const [path, content] of files) {
  const file = join('theme-out', path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
```

- **Copy `DOCS_TOKENS` first.** The object is frozen, and a set needs all the names that the style sheet uses.
- **A new name has lower-case parts with dots between them,** such as `strata.wave`. A name in a mode must be in `base` too.
- **To make the whole site in code,** give the same options as `theme` to `generateSite` of [`@tsdocurator/site`](../packages/site/getting-started.md).

## Use CSS

Name one file in `theme.css`. The build puts it after the theme:

```css
/* A variable of your own, with one value for light and one for dark. */
:root {
  --strata-wave: #c9a6f2;
}

:root[data-color-scheme='dark'] {
  --strata-wave: #7a3db8;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-color-scheme='light']) {
    --strata-wave: #7a3db8;
  }
}

.tdc-title {
  border-block-end: 0.25rem solid var(--strata-wave);
}

.tdc-footer {
  text-align: center;
}
```

The [cookbook](COOKBOOK.md) has complete rules for the background and the text of the header, the nav bar, the side panels and the main part.

### The rules

- **A token is a variable.** Write `--ds-` before the name, and `-` in place of each dot: `color.on-primary` is `var(--ds-color-on-primary)`.
- **Your rules win.** The theme is in cascade layers, and your file is in no layer. So a short selector is enough, and `!important` is not necessary.
- **Do not set a `--ds-color-` variable in `:root` here.** It wins in all four themes, also in high contrast. Use `theme.tokens` for a color.
- **Use the variables of the theme in your rules.** The rules then follow the theme that the reader chooses.
- **Keep your file short.** A later version of tsdocurator can change the name of a class. The names of the tokens are the safer choice.

### The names to use

| Selector                                 | Is                                                               |
| ---------------------------------------- | ---------------------------------------------------------------- |
| `:root[data-color-scheme='dark']`        | The dark theme that the reader chose                             |
| `:root[data-contrast='more']`            | High contrast that the reader chose                              |
| `:root[data-glass='on']`                 | Liquid glass that the reader chose. `off` is the other value.    |
| `:root[data-accent='strata']`            | An accent that the reader chose                                  |
| `:root[data-surfaces='raised']`          | The surfaces that the reader chose: `flat`, `outlined`, `raised` |
| `.tdc-header`, `.tdc-bar`                | The header, and the package bar under it                         |
| `.tdc-sidebar`, `.tdc-main`, `.tdc-rail` | The left panel, the main column and the right panel              |
| `.tdc-title`, `.tdc-footer`              | The title of a page, and its footer                              |
| `.tdc-signature`, `.tdc-code`            | A signature, and a code block                                    |
| `.tdc-badge`, `.tdc-card`                | A badge, and the card that opens over a link                     |

A reader who chose nothing gets the theme of the device. The page then has no attribute at first. So a rule for the dark theme needs both parts of the example: the attribute, and the media query.

### Liquid glass in the light theme

The light theme has no glass until the reader turns it on. The glass then has fixed colors, which do not come from your tokens. To change them, add this to your file:

```css
@layer tdc.tokens {
  :root[data-glass='on'][data-color-scheme='light']:not([data-contrast='more']) {
    --ds-color-page-image: linear-gradient(140deg, #c9a6f273, #c9a6f200 46%, #7a3db84d);
    --ds-color-panel: rgba(247, 243, 252, 0.55);
    --ds-color-surface: rgba(255, 255, 255, 0.68);
    --ds-color-surface-raised: rgba(247, 243, 252, 0.6);
  }

  @media (prefers-color-scheme: light) {
    :root[data-glass='on']:not([data-color-scheme='dark'], [data-contrast='more']) {
      --ds-color-page-image: linear-gradient(140deg, #c9a6f273, #c9a6f200 46%, #7a3db84d);
      --ds-color-panel: rgba(247, 243, 252, 0.55);
      --ds-color-surface: rgba(255, 255, 255, 0.68);
      --ds-color-surface-raised: rgba(247, 243, 252, 0.6);
    }
  }
}
```

The layer is important. In this layer, the rules that turn the glass off still win, for example in a browser that has no blur.

## Look at the result

1. Build the site, and start it:

   ```bash
   npx tsdocurator build
   npx tsdocurator serve
   ```

2. Open the first page, a page of a class, and a guide.
3. In the Appearance panel, choose Light and then Dark. Do this with High contrast off, and then on.
4. Turn on Liquid glass in the light theme and in the dark theme.
5. Choose each accent, in the light theme and in the dark theme.
6. Measure the contrast with the developer tools of your browser. Text needs 4.5:1 or more on its background, in each theme.

These pairs are the most important ones:

| Text                                 | Background                                               |
| ------------------------------------ | -------------------------------------------------------- |
| `color.text`, `color.text-muted`     | `color.page`, `color.surface-solid`, `color.panel-solid` |
| `color.primary`, and each accent     | `color.page`, `color.panel-solid`                        |
| `color.on-primary`                   | `color.primary`                                          |
| `color.code-text`, and each `code.*` | `color.code-bg`                                          |

`text.opacity.prose` makes the body text lighter, so its contrast is lower than the contrast of `color.text`.

## All tokens

The theme has 113 tokens, and the pages use 96 of them. The values here are the default ones, from [`tokens.json`](../packages/theme/tokens.json).

### Colors

To change the look, start with these. "As light" and "as dark" name the theme that gives the value.

| Token                  | Colors                                                                                     | Light                    | Dark                                                                                                               | High contrast            | Dark high contrast    |
| ---------------------- | ------------------------------------------------------------------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------ | --------------------- |
| `color.page`           | The background of the page.                                                                | `#d2d5ee`                | `#0a3a6b`                                                                                                          | `#fefdfc`                | `#0a0a0a`             |
| `color.page-image`     | The gradient over that background, with liquid glass.                                      | `none`                   | `linear-gradient(140deg, rgba(141, 150, 214, 0.5) 0%, rgba(141, 150, 214, 0) 46%, rgba(152, 215, 214, 0.38) 100%)` | as light                 | `none`                |
| `color.surface`        | The menus, the cards, the banners, the search results, and the bar with the heading.       | `rgba(254, 253, 252, 1)` | `rgba(4, 33, 63, 0.62)`                                                                                            | `rgba(254, 253, 252, 1)` | `rgba(10, 10, 10, 1)` |
| `color.surface-solid`  | `color.surface` with no glass. Also the dialogs and the switches.                          | `#fefdfc`                | `#04213f`                                                                                                          | `#fefdfc`                | `#0a0a0a`             |
| `color.surface-raised` | The callouts, the quotes and the examples.                                                 | `#f0f1fa`                | `rgba(6, 46, 88, 0.55)`                                                                                            | `#fefdfc`                | `#0a0a0a`             |
| `color.panel`          | The two side panels.                                                                       | `rgba(240, 241, 250, 1)` | `rgba(6, 46, 88, 0.5)`                                                                                             | `rgba(254, 253, 252, 1)` | `rgba(10, 10, 10, 1)` |
| `color.panel-solid`    | `color.panel` with no glass. Also the badges, and a menu item under the pointer.           | `#f0f1fa`                | `#08305a`                                                                                                          | `#fefdfc`                | `#0a0a0a`             |
| `color.text`           | The text and the headings.                                                                 | `#062e58`                | `#fefdfc`                                                                                                          | `#0a0a0a`                | `#fefdfc`             |
| `color.text-muted`     | Less important text: the side lists, the breadcrumbs, the footer.                          | `rgba(6, 46, 88, 0.72)`  | `#c4e8e8`                                                                                                          | `#0a0a0a`                | `#fefdfc`             |
| `color.border`         | The thin lines and borders.                                                                | `rgba(6, 46, 88, 0.2)`   | `rgba(196, 232, 232, 0.22)`                                                                                        | `#0a0a0a`                | `#fefdfc`             |
| `color.border-strong`  | The border of a status label, such as in a list of milestones.                             | `#062e58`                | `#fefdfc`                                                                                                          | `#0a0a0a`                | `#fefdfc`             |
| `color.primary`        | The accent: a link under the pointer, the current item of a list, a switch that is on.     | `#4a55ad`                | `#8d96d6`                                                                                                          | `#0f4a85`                | `#6fc3df`             |
| `color.on-primary`     | The text on `color.primary`, and selected text.                                            | `#fefdfc`                | `#04213f`                                                                                                          | `#fefdfc`                | `#0a0a0a`             |
| `color.accent-line`    | The line under a link, the lines between definitions, and the background of selected text. | `#8d96d6`                | `#8d96d6`                                                                                                          | `#0a0a0a`                | `#fefdfc`             |
| `color.focus`          | The ring around the item that has the keyboard focus.                                      | `#4a55ad`                | `#98d7d6`                                                                                                          | `#0f4a85`                | `#6fc3df`             |
| `color.meta`           | Small facts, such as the date of a news entry.                                             | `#062e58`                | `#98d7d6`                                                                                                          | `#0a0a0a`                | `#fefdfc`             |
| `color.logo`           | The square of the logo, for a site with no logo image.                                     | `#062e58`                | `#fefdfc`                                                                                                          | `#0a0a0a`                | `#fefdfc`             |
| `color.on-logo`        | The letter in that square.                                                                 | `#fefdfc`                | `#04213f`                                                                                                          | `#fefdfc`                | `#0a0a0a`             |
| `color.danger`         | A deprecated item, the errors of an example, and a blocked status.                         | `#b3261e`                | `#f2b8b5`                                                                                                          | `#8c1d18`                | as dark               |
| `color.success`        | The status of an item that is done.                                                        | `#1e6b34`                | `#8fd19e`                                                                                                          | `#14532a`                | as dark               |
| `color.scrim`          | The shade behind an open drawer on a small screen.                                         | `rgba(22, 24, 29, 0.35)` | as light                                                                                                           | as light                 | as light              |

### Code

| Token               | Colors                                                     | Light         | Dark          | High contrast | Dark high contrast |
| ------------------- | ---------------------------------------------------------- | ------------- | ------------- | ------------- | ------------------ |
| `color.code-bg`     | The background of a signature and of a code block.         | `#ffffff`     | `#262335`     | `#ffffff`     | `#000000`          |
| `color.code-text`   | The code that has no other color.                          | `#3b3b3b`     | `#ffffff`     | `#292929`     | `#ffffff`          |
| `color.code-border` | The border of the block.                                   | `transparent` | `transparent` | `#0f4a85`     | `#6fc3df`          |
| `code.keyword`      | `const`, `class`, `true`, a tag of HTML.                   | `#0000ff`     | `#fede5d`     | `#0f4a85`     | `#569cd6`          |
| `code.control`      | `import`, `return`, `if`.                                  | `#af00db`     | `#fede5d`     | `#b5200d`     | `#c586c0`          |
| `code.type`         | A type.                                                    | `#267f99`     | `#fe4f5a`     | `#185e73`     | `#4ec9b0`          |
| `code.variable`     | A variable, a parameter, a key of JSON, an attribute.      | `#001080`     | `#ff7edb`     | `#001080`     | `#9cdcfe`          |
| `code.function`     | A function, the name in a signature, a command of a shell. | `#795e26`     | `#36f9f6`     | `#5e2cbc`     | `#dcdcaa`          |
| `code.string`       | A string, and a removed line of a `diff`.                  | `#a31515`     | `#ff8b39`     | `#b5200d`     | `#ce9178`          |
| `code.number`       | A number, and an added line of a `diff`.                   | `#098658`     | `#f97e72`     | `#096d48`     | `#b5cea8`          |
| `code.comment`      | A comment.                                                 | `#008000`     | `#848bbd`     | `#515151`     | `#7ca668`          |

### Fonts and text

Set the three families with `theme.fonts`, or here.

| Token                  | Default                                                                         | Changes                                                                         |
| ---------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `font.family.heading`  | `'Instrument Serif', Georgia, 'Times New Roman', serif`                         | The headings, the site name, and the letter of the logo.                        |
| `font.family.body`     | `'Wire One', 'Arial Narrow', Arial, sans-serif`                                 | All other text.                                                                 |
| `font.family.code`     | `'JetBrains Mono', ui-monospace, 'SF Mono', Consolas, 'Courier New', monospace` | The code, the names of symbols, the package bar and the badges.                 |
| `font.size.prose`      | `1.375rem`                                                                      | The body text.                                                                  |
| `font.size.label`      | `1.3125rem`                                                                     | The links of the header, the labels of the panels, and the buttons.             |
| `font.size.small`      | `1.25rem`                                                                       | The footer, the banners and the captions.                                       |
| `font.size.code`       | `0.875rem`                                                                      | The code.                                                                       |
| `font.size.code-small` | `0.8125rem`                                                                     | The package bar, the side lists and the version button.                         |
| `font.size.code-tiny`  | `0.75rem`                                                                       | The badges, the breadcrumbs and the counters. On a phone, also the code blocks. |
| `font.size.title`      | `2.25rem`                                                                       | The title of the page.                                                          |
| `font.size.heading`    | `1.625rem`                                                                      | The heading of a section.                                                       |
| `font.size.subheading` | `1.25rem`                                                                       | A heading in a section, and the headings of the side panels.                    |
| `font.size.brand`      | `1.625rem`                                                                      | The site name in the header.                                                    |
| `font.weight.regular`  | `400`                                                                           | The headings and the code.                                                      |
| `font.weight.medium`   | `500`                                                                           | The name of a symbol, and the current item of a menu.                           |
| `font.weight.prose`    | `800`                                                                           | The body text and the labels.                                                   |
| `font.tracking.prose`  | `0.06em`                                                                        | The space between the letters of the body text.                                 |
| `text.opacity.prose`   | `0.75`                                                                          | The opacity of the body text. It is `1` in high contrast.                       |
| `text.opacity.label`   | `0.95`                                                                          | The opacity of the labels. It is `1` in high contrast.                          |
| `line.height.tight`    | `1.25`                                                                          | The headings.                                                                   |
| `line.height.prose`    | `1.45`                                                                          | The body text.                                                                  |
| `line.height.code`     | `1.75`                                                                          | The code blocks.                                                                |

A reader can change the text size. This changes each `font.size` token that is a number with `rem`, `em` or `px`. A value with `calc()` or `clamp()` keeps its size.

### Sizes and shapes

A size in `rem` also gets larger on a screen of 2400 pixels or more. A size in `px` does not.

| Token              | Default    | Changes                                                           |
| ------------------ | ---------- | ----------------------------------------------------------------- |
| `space.1`          | `0.25rem`  | In a small button, and between short lines.                       |
| `space.2`          | `0.5rem`   | In a menu and a table cell, and between an icon and its text.     |
| `space.3`          | `0.75rem`  | Between the items of a group, and around the panels of glass.     |
| `space.4`          | `1rem`     | In a card and a callout.                                          |
| `space.5`          | `1.5rem`   | Between two definitions, and before the items of a list.          |
| `space.6`          | `2rem`     | At the two ends of the header, and in the side panels.            |
| `space.7`          | `3rem`     | Before the footer.                                                |
| `space.8`          | `4rem`     | At the two sides of the main column, on a wide screen.            |
| `radius.sm`        | `4px`      | The hint for a key in the search.                                 |
| `radius.md`        | `8px`      | The callouts, the quotes and the items of a menu.                 |
| `radius.lg`        | `16px`     | The panels of glass, and the examples.                            |
| `radius.code`      | `0.625rem` | The code blocks.                                                  |
| `radius.card`      | `0.75rem`  | The cards, the menus and the dialogs.                             |
| `radius.badge`     | `0.875rem` | The buttons, the version button and the text fields.              |
| `radius.pill`      | `1.5rem`   | The badges, the switches and the social links.                    |
| `radius.logo`      | `0.5rem`   | The square of the logo.                                           |
| `layout.header`    | `4.5rem`   | The height of the header. A phone always has `3.5rem`.            |
| `layout.bar`       | `3rem`     | The height of the package bar. A phone always has `2.5rem`.       |
| `layout.sidebar`   | `16.5rem`  | The width of the left panel.                                      |
| `layout.rail`      | `21.5rem`  | The width of the right panel.                                     |
| `layout.icon-rail` | `3.5rem`   | The width of the left column on a tablet, which shows only icons. |
| `layout.content`   | `82rem`    | The longest line of text.                                         |
| `icon.size`        | `1.5rem`   | The icons.                                                        |
| `icon.size-small`  | `1rem`     | The icons in lists and buttons.                                   |

### Shadows, motion and layers

| Token                    | Default                              | Changes                                                                       |
| ------------------------ | ------------------------------------ | ----------------------------------------------------------------------------- |
| `shadow.md`              | `0 4px 12px rgb(0 0 0 / 0.16)`       | The code blocks and the side panels, when the reader chooses raised surfaces. |
| `shadow.card`            | `0 12px 32px rgba(22, 24, 29, 0.14)` | The menus, the cards, the dialogs and the search results.                     |
| `shadow.float`           | `0 8px 24px rgba(22, 24, 29, 0.10)`  | The social links.                                                             |
| `motion.duration.fast`   | `120ms`                              | The switches and the arrows.                                                  |
| `motion.duration.normal` | `200ms`                              | The text of a badge, which opens under the pointer.                           |
| `motion.easing.standard` | `cubic-bezier(0.2, 0, 0, 1)`         | The speed curve of all of them.                                               |
| `z.dropdown`             | `1000`                               | The package bar, the menus and the cards.                                     |
| `z.overlay`              | `1100`                               | The search.                                                                   |
| `z.modal`                | `1200`                               | The drawers on a small screen.                                                |
| `z.toast`                | `1300`                               | The link that skips to the content.                                           |

- The two high-contrast themes have no shadows. The border shows where a part ends.
- When the device or the reader asks for less motion, each `motion.duration` token is `0ms`.
- The `z` tokens are the order of the parts over each other. Keep this order when you change them.

### Liquid glass

The two high-contrast themes have no glass. The values for the light theme are the ones with the glass off.

| Token              | Does                                                                                 | Light       | Dark                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `glass.on`         | `1` with the glass, `0` with no glass. It moves the panels too, so do not change it. | `0`         | `1`                                                                                                                           |
| `glass.blur`       | The blur of the content behind the glass.                                            | `0px`       | `20px`                                                                                                                        |
| `glass.saturate`   | The strength of the colors behind the glass.                                         | `100%`      | `180%`                                                                                                                        |
| `glass.contrast`   | The contrast behind the glass. It keeps the text readable.                           | `100%`      | as light                                                                                                                      |
| `glass.brightness` | The light behind the glass. It keeps the text readable.                              | `100%`      | `60%`                                                                                                                         |
| `glass.rim`        | The thin line of light at the edge, as a `box-shadow`.                               | `0 0 #0000` | `inset 0 1px 0 rgba(254, 253, 252, 0.34), inset 0 0 0 1px rgba(196, 232, 232, 0.14), inset 0 -1px 0 rgba(152, 215, 214, 0.2)` |
| `glass.sheen`      | The soft light from the top, as a gradient.                                          | `none`      | `linear-gradient(165deg, rgba(254, 253, 252, 0.12) 0%, rgba(254, 253, 252, 0.02) 38%, rgba(152, 215, 214, 0.06) 100%)`        |
| `glass.scrollbar`  | The `scrollbar-width` of the panels.                                                 | `thin`      | `auto`                                                                                                                        |

### Tokens that the pages do not use

These names are for your own CSS and components. A new value changes nothing in the pages of tsdocurator.

| Token                  | Default                                                                         |
| ---------------------- | ------------------------------------------------------------------------------- |
| `color.on-danger`      | `#ffffff`                                                                       |
| `color.on-success`     | `#ffffff`                                                                       |
| `color.code-divider`   | `#e5e5e5`                                                                       |
| `font.family.sans`     | `'Wire One', 'Arial Narrow', Arial, sans-serif`                                 |
| `font.family.mono`     | `'JetBrains Mono', ui-monospace, 'SF Mono', Consolas, 'Courier New', monospace` |
| `font.size.xs`         | `0.75rem`                                                                       |
| `font.size.sm`         | `0.875rem`                                                                      |
| `font.size.md`         | `1rem`                                                                          |
| `font.size.lg`         | `1.25rem`                                                                       |
| `font.size.xl`         | `1.5rem`                                                                        |
| `font.size.xxl`        | `2rem`                                                                          |
| `font.weight.bold`     | `700`                                                                           |
| `line.height.normal`   | `1.5`                                                                           |
| `space.0`              | `0`                                                                             |
| `radius.full`          | `9999px`                                                                        |
| `shadow.sm`            | `0 1px 2px rgb(0 0 0 / 0.12)`                                                   |
| `motion.duration.slow` | `320ms`                                                                         |

## What a token does not change

- **The choices of a reader.** The accent, the text size, the text style, the surfaces, the width, the glass and the contrast come after your values.
- **The glass of the light theme.** Its colors are fixed. [Liquid glass in the light theme](#liquid-glass-in-the-light-theme) has the CSS for them.
- **The heading and body fonts of some languages.** Arabic, Persian, Urdu, Hebrew, Hindi, Thai, Japanese, Chinese, Korean, Russian, Ukrainian, Bulgarian and Greek get a font that has their letters. To change it, set the variable for the language in your CSS:

  ```css
  :root:lang(ja) {
    --ds-font-family-body: 'BIZ UDPGothic', sans-serif;
    --ds-font-family-heading: 'BIZ UDPGothic', sans-serif;
  }
  ```

- **The forced colors of Windows.** A browser then uses the colors of the system for almost each part of the page.
- **Some small sizes.** The size of the summary under a title is one of them. Change them with a rule in your CSS.
