# Examples: `@tsdocurator/theme`, the theme

The files of the design system of a site: the style sheet, the script of the theme and the icons.

## Give a site its own accent and no web fonts

<!-- example id="theme/own-accent" runtime="none" -->

`buildTheme` returns the files, and writes nothing to the disk. The generator decides where they go. With `fonts: false`, the site has no font files, and the pages use the fonts of the reader.

```ts file=main.ts
import { buildTheme } from '@tsdocurator/theme';

const theme = buildTheme({
  fonts: false,
  accents: { brand: { label: 'Brand', light: '#7a3db8', dark: '#c9a6f2' } },
  css: '.tdc-logo { height: 2rem; }',
});

const css = theme.files.get('assets/css/site.css') ?? '';
console.log('font files:', theme.copies.size);
console.log('accents:', Object.keys(theme.accents).join(', '));
console.log('has the accent:', css.includes('[data-accent="brand"]'));
console.log('ends with the project style:', css.trimEnd().endsWith('.tdc-logo { height: 2rem; }'));
```

```text output
font files: 0
accents: brand
has the accent: true
ends with the project style: true
```

The style of the project comes last and has no cascade layer, so it wins over the theme.
