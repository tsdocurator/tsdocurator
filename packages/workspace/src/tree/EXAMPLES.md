# Examples: the module tree

The entry points, the barrels and the files of a project, and the page of each symbol.

## Find the page of a symbol

<!-- example id="workspace/tree" runtime="none" -->

A symbol can have more than one import path. `canonical` has the one that the docs use, and `reason` says why.

```ts file=main.ts
import { extractProject } from '@tsdocurator/program';
import { buildModuleTree, discoverWorkspace } from '@tsdocurator/workspace';

const root = '../../fixtures/npm-workspaces';
const project = discoverWorkspace(root).projects[0];
if (project?.config === undefined) throw new RangeError('The fixture has no project.');

const tree = buildModuleTree(project, extractProject({ config: `${root}/${project.config}` }));
for (const [id, { module, name, reason }] of Object.entries(tree.canonical)) {
  console.log(id, '->', `${module}:${name} (${reason})`);
}
```

```text output
src/index.ts:greet -> @fx-npm/a:greet (entry)
```
