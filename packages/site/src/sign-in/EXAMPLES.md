# Examples: the sign-in of a reader

A part of a site can need a sign-in. A content server of the owner gives these files to readers with a token.

## Protect a document

<!-- example id="site/sign-in" runtime="none" -->

The static files do not have the text of the document. `protectedPart` has it, for the content server.

```ts file=main.ts
import type { IDocModel } from '@tsdocurator/core/model';
import { generateSite, type ISignInOptions } from '@tsdocurator/site';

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

const signIn: ISignInOptions = {
  protect: ['docs/guide.md'],
  content: 'https://docs.example.com/content/',
  handlers: 'export const handlers = {};',
};
const { files, protectedPart } = generateSite(model, { signIn });
const has = (all: ReadonlyMap<string, string>): boolean =>
  [...all.values()].some((text) => text.includes('Install the package.'));
console.log('public files:', has(files));
console.log('protected files:', has(protectedPart?.files ?? new Map()));
```

```text output
public files: false
protected files: true
```
