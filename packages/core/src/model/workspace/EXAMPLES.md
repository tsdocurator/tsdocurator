# Examples: the types of the workspace

The types of the projects of a workspace, and of the tree of modules.

## Print the tree of the entry points

<!-- example id="core/model-workspace" runtime="any" -->

The tree has only the structure. The data of each module is in `modules`, because one module can be in two views.

```ts file=main.ts
import type { IViewNode } from '@tsdocurator/core/model';

function print(node: IViewNode, depth = 0): void {
  console.log(`${'  '.repeat(depth)}${node.namespace ?? node.module}`);
  for (const child of node.children) print(child, depth + 1);
}

print({
  module: '@shop/queue',
  children: [
    { module: '@shop/queue/src/worker', children: [] },
    { module: '@shop/queue/src/time', namespace: 'time', children: [] },
  ],
});
```

```text output
@shop/queue
  @shop/queue/src/worker
  time
```
