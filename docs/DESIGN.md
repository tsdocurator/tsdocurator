# Design

> Source: the design deck [TypeScript docs site — Docs page design](https://claude.ai/artifact/EKHP32qqxau9XEgTLbToGc) (17 slides, last read 2026-10-10). "Strata" and its packages in the deck are placeholder names. When this file and the deck disagree, the deck wins until a decision is written here.

## 1. Form factors and themes

Each form factor is designed in four themes: **light**, **dark with liquid glass**, **high contrast (light)** and **high contrast (dark)**.

| Form factor | Viewport    | Slides                                         |
| ----------- | ----------- | ---------------------------------------------- |
| Desktop     | 4K monitor  | `docs`, `docs-dark`, `docs-hc`, `docs-dark-hc` |
| Tablet      | 1024 × 768  | `tablet`, `tablet-dark`, `tablet-hc`, `tablet-dark-hc` |
| Phone       | 390 × 844   | `mobile`, `mobile-dark`, `mobile-hc`, `mobile-dark-hc` |
| Watch       | watch       | `watch`, `watch-dark`, `watch-hc`, `watch-dark-hc` |
| Legend      | —           | `symbols` (symbol icons)                       |

The watch layout is a real target: the site is responsive from watch size to 4K (Q-15, decided).

## 2. Typography

| Use                 | Family          |
| ------------------- | --------------- |
| Headings            | Instrument Serif |
| Body text           | Wire One        |
| Every code symbol   | JetBrains Mono  |

All three become tokens (`font.heading`, `font.body`, `font.code`). By default they load from Google Fonts through a `<link>` tag; custom fonts come from the config (Q-23, decided).

## 3. Page anatomy (desktop)

1. **Header:** logo and site name, symbol search ("Search symbols, packages and guides"), external links from the config (Store and Blog in the deck), version picker, language picker, and, only when sign-in is configured, account initials and Log out. Header items have hover descriptions.
2. **Left sidebar:** *Packages* (one entry per workspace package) and *Modules* (the barrel modules of the selected package), then a filter and the selected module's symbols grouped by kind: Overview, Classes, Interfaces, Functions, Type aliases.
3. **Main column:**
   - Breadcrumb: `package / module / Symbol`.
   - Title with the symbol icon and modifier badges (for example `exported`).
   - Summary paragraph.
   - Signature block with syntax highlighting. The code blocks have the same colors (M8.4). Each block has a button that copies it. With a pointer, the button shows when the reader is in the block. On a phone, it is always beside the block. Linked types show a **hover card** with kind, module and summary (for example `Comparator<T>`).
   - Members table (*Methods*: signature and one-line summary).
   - **Playground** with runtime tabs (node, web, deno, bun), a Run control and an output line such as `node 22 · 38 ms`.
   - **News** feed: dated items labelled Release, Guide or Deprecation, from a configured feed URL (JSON, HTML or Markdown).
   - Footer: copyright and license.
4. **Right rail:**
   - *On this page:* Overview, Signature, Constructor, Methods (with each method), Playground, News.
   - *Appearance* panel: text size, text style (regular, italic, bold), accent, surfaces (flat, outlined, raised), color scheme (light, dark, system), liquid glass, high contrast, layout width (compact, comfort, wide).

"Titular components are icons": each section heading carries an icon.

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
| Liquid glass  | on/off; turns off high contrast | none: tsdocurator extension      |
| Reduced motion| (not in the deck)           | `reducedMotion`                 |

Options marked "none" are added in tsdocurator's layer over `@webkrnl/branding`. The site owner decides which values a reader can pick (the runtime set).

## 5. Symbol icons

All icons come from the `@jetbrains/icons` set. The set has no dedicated code-symbol icons, so each kind is mapped to the closest general icon. The mapping lives in `icons/map.json` so it can be changed.

- **Symbol kinds (24):** package, module (TS), module (JS), directory, namespace, class, interface, type alias, enum, enum member, function, method, generator, constructor, accessor, field, parameter, variable, type parameter, decorator, keyword, array, object, union.
- **Modifiers (8), shown as badges:** private, protected, public, static, readonly, abstract, async, exported.
- **Keyword groups:** declaration (`const`, `let`, `class`), control flow (`if`, `for`, `return`), type operator (`keyof`, `typeof`), module (`import`, `export`).
- **Stacked icons:** when several icons describe one symbol, they overlap like an avatar group, for example `protected static async *walk()` shows method plus generator with the protected, static and async badges.

`@jetbrains/icons` is the default set. The site shows a dismissable banner saying the icons belong to their owners and must not be used in licensed designs or claimed as IP. There is no fallback set. Users can replace the whole set or single icons in the config, or swap icons one by one in the generated site (`assets/icons/<name>.svg` and `map.json`); the banner shows while any default icon remains (P-029).

## 6. Changes from the deck

The deck wins when this file and the deck disagree. These changes are decisions, each with its reason.

| Token (mode)                 | Deck                    | Site                     | Reason                                                                 |
| ---------------------------- | ----------------------- | ------------------------ | ---------------------------------------------------------------------- |
| `color.text-muted` (light)   | `rgba(6, 46, 88, 0.7)`  | `rgba(6, 46, 88, 0.72)`  | Contrast on the page was 4.46:1. It is now 4.68:1 (WCAG AA is 4.5:1).  |
| `code.type` (dark)           | `#fe4450`               | `#fe4f5a`                | Contrast on the code background was 4.48:1. It is now 4.72:1.          |
| UI icons                     | drawn by hand           | `@jetbrains/icons`       | `@jetbrains/icons` is the only icon set (R-25). The symbol kinds and the modifiers use the exact icons of the deck. |

Owner decisions after the M5.3 review (2026-10-11):

- **Package bar.** The packages and the modules each take at most half of the bar. Tabs that do not fit go into a dropdown at the end of their section: a list for the packages, and a tree of dropdowns for the modules (entry points, then their barrels and namespaces). The bar never scrolls. On a phone, only the dropdowns show, with the current package and module as their labels.
- **Fixed frame.** The header and the bar stay in place. The sidebar and "On this page" are fixed to the viewport and scroll on their own. Only the main column scrolls the content.
- **Badges.** Every modifier and tag (`exported`, `readonly`, `deprecated`, `since` and others) is an icon in the stacked-icon group. A badge shows no text until the reader hovers over it or focuses it, and then it widens to show its text.

Owner decisions after the M5.4 review (2026-10-11):

- **Dropdowns stay on the screen.** A dropdown at the end of the bar opens toward the start, and the base script moves any open menu back inside the viewport.
- **Glass on pop-ups.** The hover card and the dropdown menus use the glass surface (blur and saturation) when liquid glass is on. High contrast stays solid.
- **Accordions.** The member groups of a symbol page and the sections of a module page fold. They start open, and a link into a folded section opens it.
- **Sidebar order.** The symbols of each kind group in the left sidebar are in A–Z order.

### Liquid glass

Owner decision (2026-12-28, Q-44): the header and the main content have a gradient only when liquid glass is on. Without it, the page has one color. The glass has these rules:

- **It is for navigation only.** The header, the package bar, the sidebar, "On this page", the bar with the heading, the menus, the search results and the hover card are glass. The text, the code and the tables of a page are not.
- **It is over the content.** The page goes on under the header and the bar. The two side panels and the bar with the heading have a gap around them and round corners.
- **It has an edge.** Each part has a thin light line, and a soft light from the top. A menu also has a shadow.
- **Text stays readable.** The glass makes a white picture under it darker in the dark theme, and a black picture lighter in the light theme. So text on it has a contrast of 4.5:1 or more over any content. Text in the accent color goes toward the color of the text.
- **It steps back.** There is no glass in high contrast, with forced colors, or when the device asks for less transparency.

A drawer on a small screen has a solid color.

**Version picker (M10.1).** The deck has no version picker. It is a pill beside the language picker, with the version in the code font. On a phone, the header has no room for it, so it is at the end of the package bar. The watch has neither of the two pickers. The menu has the glass surface of the other dropdowns.

The theme tests check the contrast of the text, link and code tokens in all four themes (M5.2).
