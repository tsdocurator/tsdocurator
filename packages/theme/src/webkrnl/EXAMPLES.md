# Examples: the token types of WebKrnl

The design system of WebKrnl gives the shape of a token set. This module is the only place of the package that imports it.

## Check the shape of your own token set

<!-- example id="theme/token-set" runtime="none" -->

`ITokenSet` has the values of the light theme in `base`, and the differences of each other theme in `modes`. The compiler finds a wrong key, and `buildTheme` finds a wrong token name.

```ts file=main.ts
import { buildTheme, DOCS_TOKENS, type ITokenSet } from '@tsdocurator/theme';

const own: ITokenSet = {
  base: { ...DOCS_TOKENS.base, 'color.text': '#101018' },
  modes: { ...DOCS_TOKENS.modes, dark: { ...DOCS_TOKENS.modes?.dark, 'color.text': '#f4f4fa' } },
};
console.log('files:', buildTheme({ tokens: own }).files.has('assets/css/site.css'));

try {
  buildTheme({ tokens: { base: { 'Color Text': '#101018' } } });
} catch (error) {
  console.log((error as Error).name);
}
```

```text output
files: true
DesignTokenError
```
