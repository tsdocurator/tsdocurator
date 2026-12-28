# Examples: the site generator

`generateSite` makes the pages from a model. It writes nothing: it returns the files.

## Choose the layout of the landing page

<!-- example id="site/landing" runtime="none" -->

A landing page is a Markdown file of the workspace. `wide` gives it the whole width of the window.

```ts file=main.ts
import type { IDocModel } from '@tsdocurator/core/model';
import { generateSite, type ILandingOptions } from '@tsdocurator/site';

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

const landing: ILandingOptions = { layout: 'wide', packages: false };
const page = {
  path: 'docs/index.md',
  format: 'markdown',
  body: '# Welcome\n',
  translations: {},
} as const;
const { plan, files } = generateSite({ ...model, landing: page }, { landing });
const html = files.get(plan.overview) ?? '';
console.log(plan.overview, html.includes('Welcome'), html.includes('tdc-layout-wide'));
```

```text output
current/en/index.html true true
```
