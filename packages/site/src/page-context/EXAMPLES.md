# Examples: the small parts of the templates

Most of this module is internal. `navFileOf` is public, because an application loads the data of the left panel too.

## Find the data file of the left panel

<!-- example id="site/nav-file" runtime="none" -->

The name of a package can have a `/`, so the name of the file replaces it.

```ts file=main.ts
import type { IProjectModel } from '@tsdocurator/core/model';
import { navFileOf } from '@tsdocurator/site';

const project: IProjectModel = {
  info: { name: '@shop/queue', dir: '.', role: 'library', roleSource: 'folder', manifest: {} },
  status: 'documented',
};
console.log(navFileOf(project));
```

```text output
~40shop~2fqueue.js
```
