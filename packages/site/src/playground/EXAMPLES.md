# Examples: the live examples

A site gets live examples only when it knows a runner server of its owner.

## See what a playground adds

<!-- example id="site/playground" runtime="none" -->

The site gets the scripts of the editor, of the runner client and of the sandbox. With no playground, it has none of them.

```ts file=main.ts
import type { IDocModel } from '@tsdocurator/core/model';
import { generateSite, type IPlaygroundOptions } from '@tsdocurator/site';

// `createModel` of @tsdocurator/cli makes a model from a workspace. This one has only a Markdown file.
const model: IDocModel = {
  schemaVersion: '1',
  manager: 'pnpm',
  projects: [],
  symbols: {},
  resources: [
    {
      path: 'docs/guide.md',
      origin: 'folder',
      title: 'Guide',
      type: 'guide',
      meta: {},
      body: '# Guide\n\nInstall the package.\n',
      bodyLine: 1,
      translations: {},
    },
  ],
  diagnostics: [],
};

const playground: IPlaygroundOptions = { server: 'http://127.0.0.1:4180' };
const without = generateSite(model).files;
const added = [...generateSite(model, { playground }).files.keys()].filter(
  (path) => !without.has(path),
);
console.log(
  added
    .filter((path) => !path.includes('/vendor/'))
    .sort()
    .join('\n'),
);
```

```text output
current/assets/js/console-format.js
current/assets/js/playground-frame.js
current/assets/js/playground.js
current/assets/js/runner-client.js
```
