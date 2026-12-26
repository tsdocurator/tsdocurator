# Get started with @altjsdoc/workspace

> `altjsdoc` is a placeholder name. The packages are not published yet, so this guide works in a clone of the repository. To make the clone ready, see [Set up the repository](../../howto.md#set-up-the-repository).

In this guide you find the projects of a monorepo, with their roles and their configs.

## Write a script

Save this file as `packages/workspace/start.ts`. Git ignores it. The script reads a small npm workspace of the repository.

```ts file=start.ts
import { discoverWorkspace } from '@altjsdoc/workspace';

const { manager, projects } = discoverWorkspace('../../fixtures/npm-workspaces');
console.log(manager);
for (const { name, dir, role, config } of projects) {
  console.log(name, dir, role, config);
}
```

## Run it

```bash
cd packages/workspace
node start.ts
```

```text output
npm
@fx-npm/a packages/a library packages/a/tsconfig.json
@fx-npm/b packages/b library packages/b/tsconfig.json
```

## What happened

- `discoverWorkspace` finds the package manager from the files in the root: here, the `workspaces` of `package.json`.
- Each project has a role. The folder `packages/` makes it a library. A project with the role `ignored` gets no docs.
- `config` is the `tsconfig.json` or `jsconfig.json` that altjsdoc reads for the project.

## Next steps

- To change a role, give the option `roles`, for example `{ roles: { 'packages/lab': 'ignored' } }`.
- To get the entry points, the barrels and the folders of a project, use `buildModuleTree`. The [README](README.md#build-a-module-tree) has an example.
- To read the symbols of the projects, use [`@altjsdoc/program`](../program/getting-started.md).
