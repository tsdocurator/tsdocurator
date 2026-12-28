# Examples: the tokens of the theme

The colors, the sizes and the fonts of the four themes, and the CSS that turns the liquid glass off.

## Change a token of the default set

<!-- example id="theme/change-token" runtime="none" -->

The default set is frozen, because all the code of a program uses the same object. Make a copy, and change the copy.

```ts file=main.ts
import { buildTheme, DOCS_TOKENS } from '@tsdocurator/theme';

console.log('frozen:', Object.isFrozen(DOCS_TOKENS) && Object.isFrozen(DOCS_TOKENS.base));

const tokens = { ...DOCS_TOKENS, base: { ...DOCS_TOKENS.base, 'color.primary': '#7a3db8' } };
const css = buildTheme({ tokens }).files.get('assets/css/site.css') ?? '';
console.log(/--ds-color-primary:\s*#7a3db8/.exec(css)?.[0]);
console.log('themes:', ['base', ...Object.keys(DOCS_TOKENS.modes ?? {})].join(', '));
```

```text output
frozen: true
--ds-color-primary:#7a3db8
themes: base, dark, contrast, darkContrast
```
