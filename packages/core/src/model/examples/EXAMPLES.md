# Examples: the types of the examples

The types of the code examples that stand in Markdown files beside the code.

## Count the examples that a browser can run

<!-- example id="core/model-examples" runtime="any" -->

An example with the runtime `none` never runs. The others run in a browser, on a local runner, or in both.

```ts file=main.ts
import type { IExampleFile } from '@tsdocurator/core/model';

const base = { description: '', files: [], line: 3 };
const files: readonly IExampleFile[] = [
  {
    path: 'packages/queue/src/EXAMPLES.md',
    project: '@shop/queue',
    title: 'Examples: the queue',
    intro: '',
    examples: [
      { ...base, id: 'queue/add', title: 'Add a job', runtime: 'any' },
      { ...base, id: 'queue/file', title: 'Read a file', runtime: 'none' },
    ],
  },
];
for (const { project, examples } of files) {
  const live = examples.filter((example) => example.runtime !== 'none');
  console.log(
    project,
    live.map((example) => example.title),
    `of ${examples.length}`,
  );
}
```

```text output
@shop/queue [ 'Add a job' ] of 2
```
