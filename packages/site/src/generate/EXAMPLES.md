# Examples: the generator

The result has the text of each file, by its path in the output folder.

## Make a site in two languages

<!-- example id="site/generate" runtime="none" -->

A model with no package gives a site of documents. Each language has its own folder, and both share the assets.

```ts file=main.ts
import type { IDocModel } from '@tsdocurator/core/model';
import { generateSite } from '@tsdocurator/site';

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

const { files, folder } = generateSite(model, { version: '1.0.0', targets: ['de'] });
const pages = [...files.keys()].filter((path) => /^1\.0\.0\/.*guide.*\.html$/.test(path));
console.log(folder);
console.log(pages.join('\n'));
```

```text output
1.0.0
1.0.0/en/guide/local-server.html
1.0.0/en/resources/docs/guide.html
1.0.0/de/guide/local-server.html
1.0.0/de/resources/docs/guide.html
```
