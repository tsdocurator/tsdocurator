# Examples: the types of the resources

The types of the Markdown documents of a workspace.

## List the translations that are old

<!-- example id="core/model-resources" runtime="any" -->

A translation is `outdated` when the main document changed after it.

```ts file=main.ts
import type { IResource } from '@tsdocurator/core/model';

const guide: IResource = {
  path: 'docs/guide.md',
  origin: 'folder',
  title: 'Guide',
  type: 'guide',
  meta: {},
  body: 'Start here.',
  bodyLine: 1,
  translations: {
    de: { path: 'docs/guide.de.md', title: 'Anleitung', body: '', bodyLine: 1, state: 'current' },
    fr: { path: 'docs/guide.fr.md', title: 'Guide', body: '', bodyLine: 1, state: 'outdated' },
  },
};
for (const [locale, { path, state }] of Object.entries(guide.translations)) {
  if (state !== 'current') console.log(locale, path, state);
}
```

```text output
fr docs/guide.fr.md outdated
```
