# Examples: the pool of workers

`extractProjects` reads many projects at the same time, each one in a worker thread.

## Read projects at the same time

<!-- example id="program/pool" runtime="none" -->

The results have the order of the requests. A problem costs only its own project: that project has the status `failed`, and the others are complete.

```ts file=main.ts
import { extractProjects } from '@tsdocurator/program';

const fixtures = '../../fixtures/npm-workspaces/packages';
const results = await extractProjects(
  ['a', 'not-there'].map((name) => ({
    config: `${fixtures}/${name}/tsconfig.json`,
    typescriptFrom: '.',
  })),
  { workers: 2, maxHeapMb: 1024 },
);
for (const { project, status } of results) console.log(project.split('/').at(-2), status);
```

```text output
a documented
not-there failed
```
