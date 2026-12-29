# Design

> Source: the design deck [TypeScript docs site — Docs page design](https://claude.ai/artifact/EKHP32qqxau9XEgTLbToGc) with 17 slides, last read 2026-10-10. "Strata" and its packages in the deck are placeholder names. When this file and the deck disagree, the deck is right, except for the decisions in this file.

## 1. Form factors and themes

The deck has four themes for each form factor: **light**, **dark with liquid glass**, **high contrast (light)** and **high contrast (dark)**.

| Form factor | Viewport    | Slides                                         |
| ----------- | ----------- | ---------------------------------------------- |
| Desktop     | 4K monitor  | `docs`, `docs-dark`, `docs-hc`, `docs-dark-hc` |
| Tablet      | 1024 × 768  | `tablet`, `tablet-dark`, `tablet-hc`, `tablet-dark-hc` |
| Phone       | 390 × 844   | `mobile`, `mobile-dark`, `mobile-hc`, `mobile-dark-hc` |
| Watch       | watch       | `watch`, `watch-dark`, `watch-hc`, `watch-dark-hc` |
| Legend      | —           | `symbols` (symbol icons)                       |

The site is responsive from watch size to 4K (Q-15, decided).

## 2. Typography

| Use                 | Family          |
| ------------------- | --------------- |
| Headings            | Instrument Serif |
| Body text           | Wire One        |
| Every code symbol   | JetBrains Mono  |

All three become tokens (`font.heading`, `font.body`, `font.code`). By default they load from Google Fonts through a `<link>` tag. The config can name other fonts (Q-23, decided).

## 3. Page anatomy (desktop)

1. **Header:** logo and site name, search ("Search symbols, packages and guides"), links from the config (Store and Blog in the deck), version picker and language picker. A site with a sign-in also shows the reader and Log out. Each item has a description on hover.
2. **Left sidebar:** *Packages* (one entry for each package) and *Modules* (the barrels of the selected package). Under them are a filter and the symbols of the selected module, by kind: Overview, Classes, Interfaces, Functions, Type aliases.
3. **Main column:**
   - Breadcrumb: `package / module / Symbol`.
   - Title with the symbol icon and modifier badges (for example `exported`).
   - Summary paragraph.
   - Signature block with syntax highlighting. The code blocks have the same colors. Each block has a button that copies it. With a pointer, the button shows when the reader is in the block. On a phone, it is always beside the block. Linked types show a **hover card** with kind, module and summary (for example `Comparator<T>`).
   - Members table (*Methods*: signature and one-line summary).
   - **Playground** with runtime tabs (node, web, deno, bun), a Run control and an output line such as `node 22 · 38 ms`.
   - **News** feed: items with a date and a label (Release, Guide or Deprecation), from the feed of the config (JSON, HTML or Markdown).
   - Footer: copyright and license.
4. **Right rail:**
   - *On this page:* Overview, Signature, Constructor, Methods (with each method), Playground, News.
   - *Appearance* panel: text size, text style (regular, italic, bold), accent, surfaces (flat, outlined, raised), color scheme (light, dark, system), liquid glass, high contrast, layout width (compact, comfort, wide).

Each section heading has an icon.

## 4. Appearance options and where they come from

| Option        | Values                      | WebKrnl `AppearancePreferences` |
| ------------- | --------------------------- | ------------------------------- |
| Text size     | slider                      | `fontScale` (0.875 – 1.5)       |
| Color scheme  | light, dark, system         | `colorScheme`                   |
| High contrast | on/off (and system)         | `contrast`                      |
| Layout width  | compact, comfort, wide      | none: tsdocurator extension, separate from `density` |
| Text style    | regular, italic, bold       | none                            |
| Accent        | color choice                | none                            |
| Surfaces      | flat, outlined, raised (not with high contrast) | none        |
| Liquid glass  | on/off (turns off high contrast) | none: tsdocurator extension      |
| Reduced motion| (not in the deck)           | `reducedMotion`                 |

The options with "none" are in the layer of tsdocurator over `@webkrnl/branding`. The site owner decides which values a reader can pick (the runtime set).

## 5. Symbol icons

All icons come from the `@jetbrains/icons` set. The set has no icons for code symbols, so each kind has the general icon that is nearest to it. The map is in `icons/map.json`, and a user can change it.

- **Symbol kinds (24):** package, module (TS), module (JS), directory, namespace, class, interface, type alias, enum, enum member, function, method, generator, constructor, accessor, field, parameter, variable, type parameter, decorator, keyword, array, object, union.
- **Modifiers (8), shown as badges:** private, protected, public, static, readonly, abstract, async, exported.
- **Keyword groups:** declaration (`const`, `let`, `class`), control flow (`if`, `for`, `return`), type operator (`keyof`, `typeof`), module (`import`, `export`).
- **Stacked icons:** when more than one icon describes a symbol, the icons overlap. For example, `protected static async *walk()` shows the method and generator icons with the protected, static and async badges.

`@jetbrains/icons` is the only built-in set. A banner on the site says that the icons belong to their owners. Do not use them in a licensed design, and do not claim them as your own. A user can replace the whole set or single icons in the config. In the generated site, a user can replace them one by one (`assets/icons/<name>.svg` and `map.json`). The banner shows while one default icon is there (P-029).

## 6. Changes from the deck

These changes are decisions, each with its reason.

| Token (mode)                 | Deck                    | Site                     | Reason                                                                 |
| ---------------------------- | ----------------------- | ------------------------ | ---------------------------------------------------------------------- |
| `color.text-muted` (light)   | `rgba(6, 46, 88, 0.7)`  | `rgba(6, 46, 88, 0.72)`  | Contrast on the page was 4.46:1. It is now 4.68:1 (WCAG AA is 4.5:1).  |
| `code.type` (dark)           | `#fe4450`               | `#fe4f5a`                | Contrast on the code background was 4.48:1. It is now 4.72:1.          |
| UI icons                     | drawn by hand           | `@jetbrains/icons`       | `@jetbrains/icons` is the only icon set (R-25). The symbol kinds and the modifiers use the exact icons of the deck. |

Decisions after the review of the pages (2026-10-11):

- **Package bar.** The packages and the modules each take at most half of the bar. Tabs that do not fit go into a dropdown at the end of their section. The packages have a list. The modules have a tree of dropdowns: the entry points, then their barrels and namespaces. The bar never scrolls. On a phone, only the dropdowns show, with the current package and module as their labels.
- **Fixed frame.** The header and the bar stay in place. The sidebar and "On this page" are fixed to the viewport and scroll on their own. Only the main column scrolls the content.
- **Badges.** Every modifier and tag (`exported`, `readonly`, `deprecated`, `since` and others) is an icon in the stacked-icon group. A badge shows no text until the reader hovers over it or focuses it, and then it widens to show its text.

Decisions after the review of the reader options (2026-10-11):

- **Dropdowns stay on the screen.** A dropdown at the end of the bar opens toward the start, and the base script moves any open menu back inside the viewport.
- **Glass on pop-ups.** The hover card and the dropdown menus use the glass surface (blur and saturation) when liquid glass is on. High contrast stays solid.
- **Accordions.** The member groups of a symbol page and the sections of a module page fold. They start open, and a link into a folded section opens it.
- **Sidebar order.** The symbols of each kind group in the left sidebar are in A–Z order.

### Liquid glass

Decision (2026-12-28, Q-44): the header and the main content have a gradient only when liquid glass is on. Without it, the page has one color. The glass has these rules:

- **It is for navigation only.** The glass is on the header, the package bar, the bar with the heading, the two side panels, the menus, the search results and the hover card. The text, the code and the tables of a page do not have it.
- **It is over the content.** The page goes on under the header and the bar. The two side panels and the bar with the heading have a gap around them and round corners.
- **It has an edge.** Each part has a thin light line, and a soft light from the top. A menu also has a shadow.
- **Text stays readable.** The glass makes a white picture under it darker in the dark theme, and a black picture lighter in the light theme. So text on it has a contrast of 4.5:1 or more over any content. Text in the accent color goes toward the color of the text.
- **It is not always on.** There is no glass in high contrast, with forced colors, or when the device asks for less transparency.

A drawer on a small screen has a solid color.

**Version picker.** The deck has no version picker. It is a pill beside the language picker, with the version in the code font. On a phone, the header has no room for it, so it is at the end of the package bar. The watch has neither of the two pickers. The menu has the glass surface of the other dropdowns.

The theme tests check the contrast of the text, link and code tokens in all four themes.
