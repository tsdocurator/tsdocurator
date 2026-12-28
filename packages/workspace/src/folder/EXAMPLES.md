# Examples: the folders of a workspace

Small functions that read a folder in the same way on each computer.

## Read a folder in a fixed order

<!-- example id="workspace/folder" runtime="none" -->

The order of the names does not depend on the file system or on the language of the computer. So two builds of the same workspace give the same site.

```ts file=main.ts
import { APP_FILE, folderEntries, isAppProject } from '@tsdocurator/workspace';

const root = '../../fixtures/npm-workspaces/packages';
console.log(
  folderEntries(root)
    .map((entry) => entry.name)
    .join(', '),
);
console.log(`a has ${APP_FILE}:`, isAppProject(`${root}/a`));
```

```text output
a, b
a has .tsdocurator/app.json: false
```
