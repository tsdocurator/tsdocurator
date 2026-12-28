# Examples: a new framework project

`createApp` writes a project that is yours. tsdocurator writes only its generated zone again.

## Make a project for the docs

<!-- example id="app/create" runtime="none" -->

The function returns the paths that it wrote. The name of the package comes from the name of the folder.

```ts file=main.ts
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '@tsdocurator/app';

const root = mkdtempSync(join(tmpdir(), 'app-example-'));
const app = join(root, 'My Docs');

const files = createApp({ app, root, framework: 'vue', title: 'Queues' });
console.log(files.filter((path) => path.endsWith('.vue')));
console.log(JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).name);

rmSync(root, { recursive: true });
```

```text output
[ 'src/App.vue' ]
my-docs
```

## Do not replace files that are there

<!-- example id="app/folder-in-use" runtime="none" -->

A folder with files gives an `AppFolderError`, and nothing changes.

```ts file=main.ts
import { AppFolderError, createApp } from '@tsdocurator/app';

try {
  createApp({ app: 'src', root: '.', framework: 'react', title: 'Queues' });
} catch (error) {
  console.log(error instanceof AppFolderError && error.name);
}
```

```text output
AppFolderError
```
