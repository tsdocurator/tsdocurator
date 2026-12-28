# Examples: the reader options of the theme

The accent, the text style, the surfaces, the width and the liquid glass that a reader can choose.

## Write the CSS of your accents

<!-- example id="theme/accent-css" runtime="any" -->

Each accent has a color for the light theme and one for the dark theme. The name goes into an attribute selector, so only lower-case letters, digits and hyphens are correct.

```ts file=main.ts
import { appearanceCss, DEFAULT_ACCENTS } from '@tsdocurator/theme';

const accents = {
  ...DEFAULT_ACCENTS,
  brand: { label: 'Brand', light: '#7a3db8', dark: '#c9a6f2' },
};
const css = appearanceCss(accents);
console.log(css.split('\n').filter((line) => line.includes('"brand"')).length, 'rules');

try {
  appearanceCss({ 'My Brand': accents.brand });
} catch (error) {
  console.log((error as Error).message);
}
```

```text output
6 rules
The accent name "My Brand" must be lower-case letters, digits and hyphens.
```
