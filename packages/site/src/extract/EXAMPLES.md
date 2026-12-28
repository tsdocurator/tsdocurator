# Examples: the text to translate

`contentSources` lists each piece of text of a site that a translator can translate.

## List the text of the documents

<!-- example id="site/extract" runtime="none" -->

Each piece has a key that does not change when the text changes, so a tool can find the old translation.

```ts file=main.ts
import type { IDocModel } from '@tsdocurator/core/model';
import { contentSources } from '@tsdocurator/site';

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

for (const { key, text } of contentSources(model)) console.log(key.split('/')[0], text);
```

```text output
res:docs Guide
res:docs Install the package.
```
