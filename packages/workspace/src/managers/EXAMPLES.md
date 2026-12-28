# Examples: the package managers

How tsdocurator finds the projects of pnpm, npm, Yarn, Bun and TypeScript project references.

## Read the packages of a pnpm workspace file

<!-- example id="workspace/pnpm" runtime="any" -->

The function reads only the list `packages`. So the package needs no YAML parser.

```ts file=main.ts
import { readPnpmPackages } from '@tsdocurator/workspace';

const file = `packages:
  - 'packages/*'
  - "apps/*"   # the websites
  - '!**/test/**'
catalog:
  typescript: 6.0.2
`;
console.log(readPnpmPackages(file));
```

```text output
[ 'packages/*', 'apps/*', '!**/test/**' ]
```

## Add your own workspace tool

<!-- example id="workspace/hook" runtime="none" -->

A hook looks at the root folder and gives the globs of the projects, or `undefined` when the workspace is not of its tool. The hooks of plugins come before `BUILT_IN_WORKSPACES`.

```ts file=main.ts
import { definePlugin } from '@tsdocurator/core/plugin';
import { BUILT_IN_WORKSPACES, discoverWorkspace } from '@tsdocurator/workspace';

const plugin = definePlugin({
  name: 'our-monorepo',
  schemaVersion: '0.1.0',
  hooks: { workspace: { detect: () => ({ manager: 'ours', patterns: ['packages/a'] }) } },
});
const root = '../../fixtures/npm-workspaces';

const own = discoverWorkspace(root, { plugins: [plugin] });
console.log(
  own.manager,
  own.projects.map((project) => project.dir),
);
const first = BUILT_IN_WORKSPACES.map((hook) => hook.detect(root)).find((it) => it !== undefined);
console.log(first);
```

```text output
ours [ 'packages/a' ]
{ manager: 'npm', patterns: [ 'packages/*' ] }
```
