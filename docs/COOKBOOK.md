# Cookbook: colors for each part of the page

These recipes change the background and the text of one part of the page: the header, the nav bar, the side panels, or the main part. Each recipe has values for all four themes, with the glass on and off.

- [What paints each part](#what-paints-each-part)
- [Before you start](#before-you-start)
- [The header](#the-header)
- [The nav bar](#the-nav-bar)
- [The side panels](#the-side-panels)
- [The main part](#the-main-part)
- [Change only one theme](#change-only-one-theme)
- [Change the glass](#change-the-glass)
- [Look at the result](#look-at-the-result)

To change the colors of the complete site, use tokens in the config. [Make your own design system](DESIGN-SYSTEM.md) shows how. Use this cookbook when one part needs colors that the other parts do not have.

## What paints each part

No token belongs to the header, the nav bar or the main part alone. The header and the nav bar also use another token when the glass is on:

| Part                                     | Background, no glass                                                      | Background, with glass               | Text                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------ |
| Header: `.tdc-header`                    | `color.page`, because it has none of its own                              | `glass.sheen` over `color.surface`   | `color.text`                                           |
| Nav bar: `.tdc-bar`                      | `color.page`, because it has none of its own                              | The same sheet as the header         | `color.text-muted`, and `color.text` for the open item |
| Side panels: `.tdc-sidebar`, `.tdc-rail` | `color.panel`, and `color.panel-solid` after a reader turns the glass off | `glass.sheen` over `color.panel`     | `color.text-muted`, and `color.text` for the headings  |
| Main part: `.tdc-main`                   | `color.page`, because it has none of its own                              | `color.page-image` over `color.page` | `color.text`, and `color.text-muted` for the details   |

So a new `color.page` changes the header of the light theme, but almost nothing in the header of the dark theme. The dark theme has glass from the start, and its header shows `color.surface`.

The two high-contrast themes never have glass.

## Before you start

1. Make a CSS file, and name it in the config:

   ```yaml
   theme:
     css: brand/docs.css
   ```

2. Copy this base to the start of the file. All recipes need it.

   ```css
   /* The switches: one is on, and the other is empty. */
   :root {
     --if-normal: initial;
     --if-contrast: ;
   }

   /* The reader turned the high contrast on. */
   :root[data-contrast='more'] {
     --if-normal: ;
     --if-contrast: initial;
   }

   /* The device asks for high contrast, and the reader did not turn it off. */
   @media (prefers-contrast: more) {
     :root:not([data-contrast='normal']) {
       --if-normal: ;
       --if-contrast: initial;
     }
   }

   /* How much light goes through a part, with the glass on. */
   :root {
     --strata-clear: calc(20% * var(--ds-glass-on));
   }

   /* The header and the nav bar are one sheet of glass. These rules make two. */
   .tdc-header::before {
     block-size: var(--tdc-header);
   }

   .tdc-bar::before {
     content: '';
     position: absolute;
     z-index: -1;
     inset: 0;
     background: var(--ds-glass-sheen), var(--ds-color-surface);
     -webkit-backdrop-filter: var(--tdc-glass);
     backdrop-filter: var(--tdc-glass);
     opacity: var(--ds-glass-on);
   }

   /* A menu that opens from the header or the nav bar keeps the colors of the page. */
   :root {
     --page-text: var(--ds-color-text);
     --page-muted: var(--ds-color-text-muted);
     --page-border: var(--ds-color-border);
     --page-primary: var(--ds-color-primary);
     --page-line: var(--ds-color-accent-line);
     --page-focus: var(--ds-color-focus);
   }

   :is(.tdc-header, .tdc-bar) :is(.tdc-more-menu, .tdc-version-menu, .tdc-search-panel, dialog) {
     --ds-color-text: var(--page-text);
     --ds-color-text-muted: var(--page-muted);
     --ds-color-border: var(--page-border);
     --ds-color-primary: var(--page-primary);
     --ds-color-accent-line: var(--page-line);
     --ds-color-focus: var(--page-focus);

     color: var(--page-text);
   }

   /* On a phone, the version is in the nav bar. So it has the colors of that bar. */
   @media (max-width: 767px) {
     .tdc-header > :is(.tdc-version, .tdc-version-picker) {
       --ds-color-text: var(--strata-nav-text, var(--page-text));
       --ds-color-border: var(--strata-nav-muted, var(--page-border));
     }
   }
   ```

3. Copy the recipes that you want after the base. Each one works without the others.
4. Change the values. Keep the names.

A color in a recipe has four values. `light-dark()` has the one of the light theme first, and then the one of the dark theme:

```css
:root {
  --strata-example:
    var(--if-normal, light-dark(#4b2a73, #2b1747))
    var(--if-contrast, light-dark(#ffffff, #000000));
}
```

- The first line is for normal contrast, and the second line is for high contrast.
- Do not write a comma between the two lines. The switches keep only one of them.
- The theme sets `color-scheme`, so `light-dark()` follows the choice of the reader, and not only the device.

You do not write a color for the glass. A recipe takes the color of the theme, and lets `--strata-clear` of the light through when the glass is on.

## The header

The header of this recipe is purple with white text. In high contrast, it is white or black.

```css
:root {
  --strata-header:
    var(--if-normal, light-dark(#4b2a73, #2b1747))
    var(--if-contrast, light-dark(#ffffff, #000000));
  --strata-header-text:
    var(--if-normal, light-dark(#ffffff, #fbf8ff))
    var(--if-contrast, light-dark(#0a0a0a, #ffffff));
  /* The line under the link of the open page, and under the search with the focus. */
  --strata-header-line:
    var(--if-normal, #c9a6f2)
    var(--if-contrast, light-dark(#4b2a73, #c9a6f2));
}

/* The background. */
.tdc-header::before {
  background: color-mix(in srgb, var(--strata-header), transparent var(--strata-clear));
  opacity: 1;
}

/* The text, the icons and the search field. */
.tdc-header {
  --ds-color-text: var(--strata-header-text);
  --ds-color-text-muted: var(--strata-header-text);
  --ds-color-border: var(--strata-header-text);
  --ds-color-primary: var(--strata-header-text);
  --ds-color-focus: var(--strata-header-text);
  --ds-color-accent-line: var(--strata-header-line);

  color: var(--strata-header-text);
}
```

- The background is on `::before`. Do not put it on `.tdc-header`: with the glass, the page scrolls over a background that is there.
- To change only the background, remove the last rule. To change only the text, remove the rule before it.
- The logo has its own tokens: `color.logo` and `color.on-logo`. For a logo from a file, use one that is easy to see on both backgrounds, or give a file for each: see [Logo and favicon](CONFIG.md#logo-and-favicon).

## The nav bar

The nav bar is the row with the packages and the modules, under the header.

```css
:root {
  --strata-nav:
    var(--if-normal, light-dark(#e3d6f5, #1d1030))
    var(--if-contrast, light-dark(#ffffff, #000000));
  /* The labels and the open item. */
  --strata-nav-text:
    var(--if-normal, light-dark(#2a1647, #fbf8ff))
    var(--if-contrast, light-dark(#0a0a0a, #ffffff));
  /* The other items. */
  --strata-nav-muted:
    var(--if-normal, light-dark(#4a3566, #d9c8ef))
    var(--if-contrast, light-dark(#0a0a0a, #ffffff));
  /* The line under the open item. */
  --strata-nav-line:
    var(--if-normal, light-dark(#7a3db8, #c9a6f2))
    var(--if-contrast, light-dark(#4b2a73, #c9a6f2));
}

/* The background. */
.tdc-bar::before {
  background: color-mix(in srgb, var(--strata-nav), transparent var(--strata-clear));
  opacity: 1;
}

/* The text. */
.tdc-bar {
  --ds-color-text: var(--strata-nav-text);
  --ds-color-text-muted: var(--strata-nav-muted);
  --ds-color-border: var(--strata-nav-muted);
  --ds-color-primary: var(--strata-nav-text);
  --ds-color-focus: var(--strata-nav-text);
  --ds-color-accent-line: var(--strata-nav-line);

  color: var(--strata-nav-muted);
}
```

- A phone shows two dropdowns in place of the items. They get the same colors.
- A watch has no nav bar.
- The menus of the dropdowns keep the colors of the page. To change them too, change `color.surface` in the config.

## The side panels

The left panel has the list of symbols. The right panel has the contents of the page and the Appearance panel. This recipe makes both dark, also in the light theme.

```css
:root {
  --strata-side:
    var(--if-normal, light-dark(#2a1647, #180d29))
    var(--if-contrast, light-dark(#ffffff, #000000));
  /* An item under the pointer, and the switches. */
  --strata-side-raised:
    var(--if-normal, light-dark(#432a66, #2d1b47))
    var(--if-contrast, light-dark(#ffffff, #000000));
  /* The headings and the open item. */
  --strata-side-text:
    var(--if-normal, light-dark(#ffffff, #fbf8ff))
    var(--if-contrast, light-dark(#0a0a0a, #ffffff));
  /* The lists. */
  --strata-side-muted:
    var(--if-normal, #d9c8ef)
    var(--if-contrast, light-dark(#0a0a0a, #ffffff));
  /* The accent: a link under the pointer, and a switch that is on. */
  --strata-side-accent:
    var(--if-normal, #c9a6f2)
    var(--if-contrast, light-dark(#4b2a73, #c9a6f2));
}

.tdc-sidebar,
.tdc-rail {
  /* The background, then the one of an open drawer on a small screen. */
  --ds-color-panel: color-mix(in srgb, var(--strata-side), transparent var(--strata-clear));
  --ds-color-panel-solid: var(--strata-side);
  --ds-color-surface-solid: var(--strata-side-raised);
  --ds-glass-sheen: none;

  /* The text and the lines. */
  --ds-color-text: var(--strata-side-text);
  --ds-color-text-muted: var(--strata-side-muted);
  --ds-color-border: var(--strata-side-muted);
  --ds-color-primary: var(--strata-side-accent);
  --ds-color-on-primary: var(--strata-side);
  --ds-color-focus: var(--strata-side-accent);
  --ds-color-accent-line: var(--strata-side-accent);
  --tdc-accent-text: var(--strata-side-text);

  color: var(--strata-side-text);
}
```

- For one panel only, remove `.tdc-sidebar` or `.tdc-rail` from the selector.
- A reader who chooses flat surfaces gets panels with no background. The page is then behind the text. Add this rule to keep your background:

  ```css
  :root[data-surfaces='flat'] :is(.tdc-sidebar, .tdc-rail) {
    background: var(--strata-side);
  }
  ```

## The main part

The main part has no background of its own, so it shows the page. There are two ways to change it.

### The complete page

Use the config. The header, the nav bar and the space around the panels change too, but not a part that has a recipe of this cookbook.

```yaml
theme:
  tokens:
    base:
      color.page: '#f3ecfb'
      color.text: '#2a1647'
      color.text-muted: '#5d4a7a'
      color.meta: '#2a1647'
    dark:
      color.page: '#1d1030'
      # The gradient of the glass. `none` gives one color.
      color.page-image: >-
        linear-gradient(140deg, rgba(201, 166, 242, 0.3), rgba(201, 166, 242, 0) 46%,
        rgba(122, 61, 184, 0.35))
      color.text: '#fbf8ff'
      color.text-muted: '#d9c8ef'
      color.meta: '#d9c8ef'
    contrast:
      color.page: '#ffffff'
      color.text: '#0a0a0a'
      color.text-muted: '#0a0a0a'
    darkContrast:
      color.page: '#000000'
      color.text: '#ffffff'
      color.text-muted: '#ffffff'
```

The light theme gets its gradient only when a reader turns the glass on. [Liquid glass in the light theme](DESIGN-SYSTEM.md#liquid-glass-in-the-light-theme) shows how to change that gradient.

### Only the middle column

```css
:root {
  --strata-main:
    var(--if-normal, light-dark(#fbf8ff, #241539))
    var(--if-contrast, light-dark(#ffffff, #000000));
  --strata-main-text:
    var(--if-normal, light-dark(#2a1647, #fbf8ff))
    var(--if-contrast, light-dark(#0a0a0a, #ffffff));
  /* The breadcrumbs, the details and the footer. */
  --strata-main-muted:
    var(--if-normal, light-dark(#5d4a7a, #d9c8ef))
    var(--if-contrast, light-dark(#0a0a0a, #ffffff));
}

.tdc-main {
  /* The badges have a ring in the color of the page. */
  --ds-color-page: var(--strata-main);
  --ds-color-text: var(--strata-main-text);
  --ds-color-text-muted: var(--strata-main-muted);
  --ds-color-meta: var(--strata-main-muted);

  background: color-mix(in srgb, var(--strata-main), transparent var(--strata-clear));
  color: var(--strata-main-text);
}
```

- **Keep a light background in a light theme, and a dark one in a dark theme.** The code blocks, the tables and the callouts in the main part have colors for that.
- The bar with the heading, which shows when you scroll, has the background `color.surface`.
- The code blocks have their own tokens: `color.code-bg`, `color.code-text` and the names with `code.`.

## Change only one theme

Give the other themes a color of the design system. This header is purple in the light theme only:

```css
:root {
  --strata-header:
    var(--if-normal, light-dark(#4b2a73, var(--ds-color-surface-solid)))
    var(--if-contrast, var(--ds-color-page));
  --strata-header-text:
    var(--if-normal, light-dark(#ffffff, var(--page-text)))
    var(--if-contrast, var(--page-text));
  --strata-header-line: var(--page-line);
}
```

For a side panel, that color is `var(--ds-color-panel-solid)`. In the text, use `var(--page-text)` and `var(--page-muted)` from the base. A part changes `--ds-color-text` for itself, so that name has the new color there.

## Change the glass

- **More or less clear:** change the `20%` of `--strata-clear` in the base. With `0%`, your parts have one flat color, also with the glass on. With more than `30%`, the text can be hard to read over a white picture or a dark code block.
- **One part only:** write `transparent 0%` in place of `transparent var(--strata-clear)` in the recipe of that part.
- **The soft light of the default glass:** add `var(--ds-glass-sheen)` before the color. Do this only with a light background in the light theme, because the light is white:

  ```css
  .tdc-bar::before {
    background:
      var(--ds-glass-sheen),
      color-mix(in srgb, var(--strata-nav), transparent var(--strata-clear));
  }
  ```

- **No glass:** a reader can turn it off in the Appearance panel. A browser with no blur, and a device that asks for less transparency, also have no glass. The recipes then use the full color.

## Look at the result

1. Build the site, and start it:

   ```bash
   npx tsdocurator build
   npx tsdocurator serve
   ```

2. Open the page of a class.
3. In the Appearance panel, choose Light and Dark, each with the high contrast off and on.
4. Turn the glass on in the light theme, and off in the dark theme.
5. Open a menu of the nav bar, and search for a word. The menus must have the colors of the page.
6. Make the window as small as a phone, and open the two panels.
7. Measure the contrast of the text in each theme. It must be 4.5:1 or more.

In the forced colors of Windows, the browser uses the colors of the system, and not the ones of these recipes.
