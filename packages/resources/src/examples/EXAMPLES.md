# Examples: the example files

An example file is Markdown. Each second-level heading starts an example, and a marker gives its id.

## Read the examples of a text

<!-- example id="resources/parse-examples" runtime="none" -->

A code block with `file=` is a source file. A block with the word `output` has the expected output. A heading with no marker is a problem, and its example stays in the result.

```ts file=main.ts
import { parseExamples } from '@tsdocurator/resources';

const fence = '`'.repeat(3);
const { title, examples, problems } = parseExamples(
  [
    '# The queue',
    '## Add a value',
    '<!-- example id="queue/add" runtime="browser" -->',
    `${fence}ts file=main.ts\nconsole.log(1);\n${fence}`,
    `${fence}text output\n1\n${fence}`,
    '## Take a value',
    `${fence}ts file=main.ts\nconsole.log(2);\n${fence}`,
  ].join('\n\n'),
);
console.log(title);
for (const { id, runtime, files, output } of examples) {
  console.log(id, runtime, files[0]?.name, output);
}
for (const { code, line } of problems) console.log(code, 'in line', line);
```

```text output
The queue
queue/add browser main.ts 1
take-a-value any main.ts undefined
example-marker in line 15
```

## Find the example files of a workspace

<!-- example id="resources/discover-examples" runtime="none" -->

The result has every `EXAMPLES.md` and every `*.example.md` of the projects.

```ts file=main.ts
import { discoverExamples } from '@tsdocurator/resources';

const { files } = discoverExamples('../../fixtures/pnpm-workspace', {
  projects: [{ name: '@fx/lib-barrels', dir: 'packages/lib-barrels' }],
});
for (const { path, examples } of files) console.log(path, examples.map(({ id }) => id).join(' '));
```

```text output
packages/lib-barrels/src/EXAMPLES.md lib-barrels/limit
packages/lib-barrels/src/collections/EXAMPLES.md collections/jobs collections/page packages/lib-barrels/src/collections/EXAMPLES.md/an-example-with-no-marker
packages/lib-barrels/src/collections/priority-queue.example.md packages/lib-barrels/src/collections/priority-queue.example.md/take-the-largest-value
packages/lib-barrels/src/text/EXAMPLES.md collections/jobs-2
```
