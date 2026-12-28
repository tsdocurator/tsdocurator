# Examples: the public part of a model

A site can have parts that only a signed-in reader gets.

## Remove the protected files of a model

<!-- example id="site/protected" runtime="none" -->

The public pages come from the smaller model, so they cannot show a part of a protected file.

```ts file=main.ts
import type { IDocModel } from '@tsdocurator/core/model';
import { protection, publicModel } from '@tsdocurator/site';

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

const { covers, everything } = protection(['docs/internal/**', 'docs/guide.md']);
console.log(covers('docs/internal/plan.md'), covers('docs/start.md'), everything);
console.log(publicModel(model, covers).resources?.length);
```

```text output
true false false
0
```
