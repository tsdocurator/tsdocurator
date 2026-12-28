# Examples: the projects of a workspace

`discoverWorkspace` finds the package manager, the projects and the role of each project.

## Leave a project out of the docs

<!-- example id="workspace/roles" runtime="none" -->

A project with the role `ignored` gets no docs. The key of `roles` is a glob of folders. `roleSource` says where a role comes from.

```ts file=main.ts
import { discoverWorkspace } from '@tsdocurator/workspace';

const { manager, projects, diagnostics } = discoverWorkspace('../../fixtures/npm-workspaces', {
  roles: { 'packages/b': 'ignored' },
});
console.log(manager);
for (const { name, role, roleSource } of projects) console.log(name, role, roleSource);
console.log('problems:', diagnostics.length);
```

```text output
npm
@fx-npm/a library folder
@fx-npm/b ignored config
problems: 0
```
