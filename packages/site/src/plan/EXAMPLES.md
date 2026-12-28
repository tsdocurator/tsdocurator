# Examples: the plan of the pages

`planSite` gives each part of a model its page, before any page is made.

## Find the page of a document

<!-- example id="site/plan" runtime="none" -->

The templates ask the plan for each link, so no page links to a page that is not there.

```ts file=main.ts
import type { IDocModel } from '@tsdocurator/core/model';
import { planSite } from '@tsdocurator/site';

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

const plan = planSite(model, { version: '1.0.0', locale: 'en' });
console.log(plan.overview);
console.log(plan.resources.get('docs/guide.md')?.path);
console.log(plan.pathOf({ ref: '@shop/queue:Queue' }));
```

```text output
1.0.0/en/index.html
1.0.0/en/resources/docs/guide.html
undefined
```
