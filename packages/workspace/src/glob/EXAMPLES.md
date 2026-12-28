# Examples: the globs of a workspace

The patterns that package managers use to name the folders of the projects.

## Test a path against a glob

<!-- example id="workspace/glob-test" runtime="any" -->

`*` matches one part of a path. `**` matches any number of parts.

```ts file=main.ts
import { globToRegExp } from '@tsdocurator/workspace';

for (const glob of ['packages/*', 'packages/**', '**/*.spec.*']) {
  const pattern = globToRegExp(glob);
  const paths = ['packages/core', 'packages/ui/button', 'src/queue.spec.ts'];
  console.log(glob, '->', paths.filter((path) => pattern.test(path)).join(', '));
}
```

```text output
packages/* -> packages/core
packages/** -> packages/core, packages/ui/button
**/*.spec.* -> src/queue.spec.ts
```

## Find the projects that the globs name

<!-- example id="workspace/glob-expand" runtime="none" -->

Only a folder with a `package.json` counts. A glob that starts with `!` takes folders out again.

```ts file=main.ts
import { expandWorkspaceGlobs } from '@tsdocurator/workspace';

const root = '../../fixtures/npm-workspaces';
console.log(expandWorkspaceGlobs(root, ['.', 'packages/*', '!packages/b']));
```

```text output
[ '', 'packages/a' ]
```
