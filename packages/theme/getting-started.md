# Get started with @tsdocurator/theme

> This guide works in a clone of the repository. To make the clone ready, see [Prepare the repository](../../howto.md#prepare-the-repository). For your own project, install `@tsdocurator/theme`.

In this guide you change the primary color of the default theme, and see the files that a site gets.

## Write a script

Save this file as `packages/theme/start.ts`. Git ignores it.

```ts file=start.ts
import { buildTheme, DOCS_TOKENS } from '@tsdocurator/theme';

const theme = buildTheme({
  tokens: { ...DOCS_TOKENS, base: { ...DOCS_TOKENS.base, 'color.primary': '#7a3db8' } },
  fonts: false,
});

console.log([...theme.files.keys()].filter((path) => !path.endsWith('.svg')).join('\n'));
console.log('icons:', [...theme.files.keys()].filter((path) => path.endsWith('.svg')).length);
console.log('needs the icon notice:', theme.iconNotice);
```

## Run it

```bash
cd packages/theme
node start.ts
```

```text output
assets/icons/map.json
assets/icons/LICENSE-jetbrains-icons.txt
assets/css/site.css
assets/js/theme.js
icons: 83
needs the icon notice: true
```

## What happened

- `DOCS_TOKENS` is the default token set. It has the values of the light theme in `base`, and the changes of the dark and the high-contrast themes in `modes`.
- `buildTheme` returns the files, by their path in the site. It writes nothing.
- With `fonts: false`, the site has no font files. The default is a copy of three fonts, and `copies` names their files.
- The icons come from `@jetbrains/icons`, so the site shows a notice about their owners. When you replace all of them, `iconNotice` is `false`.

## Next steps

- Most projects do not need this package. The options `theme.tokens`, `theme.fonts` and `theme.icons` of the [config file](../../docs/CONFIG.md#options) do the same.
- When you change a color, check its contrast in each of the four themes.
- To make a site with your theme, give the same options as `theme` to `generateSite` of [`@tsdocurator/site`](../site/getting-started.md).
