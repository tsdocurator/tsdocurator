# Examples: the model of a workspace

`createModel` reads the workspace and links all of its comments. The commands `json`, `lint` and `build` start with it.

## Print the symbols of a package

<!-- example id="cli/model" runtime="none" -->

A folder with one package is a workspace too. `workers: 0` reads the projects in this thread, which is faster for a small workspace.

```ts file=main.ts
import { createModel } from '@tsdocurator/cli';

const model = await createModel('../../fixtures/npm-workspaces/packages/a', {
  typescript: 'typescript',
  typescriptFrom: '.',
  workers: 0,
});
for (const { info, status } of model.projects) console.log(info.name, status);
for (const [ref, { kind }] of Object.entries(model.symbols)) console.log(kind, ref);
```

```text output
@fx-npm/a documented
function @fx-npm/a:greet
```
