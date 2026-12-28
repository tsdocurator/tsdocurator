# Examples: the files of the output root

The versions of a site share the files of the output root.

## Make the root again after a version is gone

<!-- example id="site/refresh-root" runtime="none" -->

`readVersions` reads the records of the versions from the output folder. The root needs no other file.

```ts file=main.ts
import { refreshRoot, type IVersionRecord } from '@tsdocurator/site';

const record = (version: string): IVersionRecord => ({
  format: 1,
  folder: version,
  version,
  kind: 'release',
  locales: ['en'],
  build: 'a1b2c3d4',
  pages: { '': ['index', 'guide'] },
  moved: {},
});
const files = refreshRoot({ versions: [record('1.0.0'), record('1.1.0')] });
console.log([...files.keys()].join('\n'));
```

```text output
latest/en/index.html
latest/en/guide.html
latest/index.html
versions.en.html
versions.html
index.html
versions.js
versions.json
```
