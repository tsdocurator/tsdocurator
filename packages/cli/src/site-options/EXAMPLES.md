# Examples: the options of the site

`siteOptions` turns the config into the options of `generateSite`, and reads the files that the config names.

## Read the options of a config

<!-- example id="cli/site-options" runtime="none" -->

A wrong token name is an error of the config. A sandbox page with no encryption is only a warning.

```ts file=main.ts
import { ConfigError, siteOptions } from '@tsdocurator/cli';

const { options, warnings } = await siteOptions({
  dir: '.',
  config: {
    title: 'Shop',
    playground: { server: 'http://127.0.0.1:8787', sandbox: 'http://sandbox.example.com' },
  },
});
console.log(options.title, options.playground?.server);
console.log(warnings.map((warning) => warning.split(':')[0]));

try {
  await siteOptions({
    dir: '.',
    config: { theme: { tokens: { base: { 'color.acent': '#c00' } } } },
  });
} catch (error) {
  if (error instanceof ConfigError) console.log(error.problems);
}
```

```text output
Shop http://127.0.0.1:8787
[ 'playground.sandbox' ]
[ '/theme/tokens/base: the theme has no token "color.acent"' ]
```
