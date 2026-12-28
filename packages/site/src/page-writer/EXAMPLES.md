# Examples: the writers of a page

A page is HTML, or a record for an application that draws the page itself.

## Get the pages as records

<!-- example id="site/records" runtime="none" -->

With `output: 'records'`, each page is a JSON file with its parts.

```ts file=main.ts
import type { IDocModel } from '@tsdocurator/core/model';
import { generateSite, type IPageRecord } from '@tsdocurator/site';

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

const { files } = generateSite(model, { output: 'records' });
const path = [...files.keys()].find((each) => each.endsWith('guide.html.json')) ?? '';
const page = JSON.parse(files.get(path) ?? '{}') as IPageRecord;
console.log(path);
console.log(page.format, page.lang, page.layout, page.title);
```

```text output
current/en/resources/docs/guide.html.json
1 en page Guide · Documentation
```
