# Examples: the lookup of a reference

`resolveReference` finds the target of a link that is not in a doc comment, for example in a README.

## Find the page of a link

<!-- example id="core/resolve" runtime="none" -->

A name that is one time in the workspace needs no module. A web address is its own target.

```ts file=main.ts
import ts from 'typescript';

import { extractProgram } from '@tsdocurator/core/extractor';
import { linkModel, resolveReference } from '@tsdocurator/core/linker';

// A program with one file, which is in memory.
const file = '/shop/src/index.ts';
const code = `
/** A list of jobs. */
export class Queue {
  /** Adds a job. */
  add(job: string): void {}
}
`;
const host = ts.createCompilerHost({});
host.getSourceFile = (name) =>
  name === file ? ts.createSourceFile(name, code, ts.ScriptTarget.ES2023, true) : undefined;
const program = ts.createProgram([file], { noLib: true }, host);
const contents = extractProgram(ts, program, { projectDir: '/shop' });

// The place of each symbol. `buildModuleTree` of @tsdocurator/workspace makes this for a real project.
const module = '@shop/queue';
const canonical = Object.fromEntries(
  Object.values(contents.symbols)
    .filter((symbol) => symbol.parent === undefined)
    .map(({ id, name }) => [id, { module, name, reason: 'entry', alsoExportedFrom: [] } as const]),
);
const model = linkModel({
  root: '/shop',
  manager: 'pnpm',
  projects: [
    {
      info: { name: module, dir: '.', role: 'library', roleSource: 'folder', manifest: {} },
      extraction: {
        project: 'tsconfig.json',
        typescriptVersion: ts.version,
        status: 'documented',
        diagnostics: [],
        layout: {},
        ...contents,
      },
      tree: {
        project: module,
        modules: {},
        imports: [],
        files: { module, children: [] },
        canonical,
        diagnostics: [],
      },
    },
  ],
});

for (const text of ['Queue', 'Queue#add', 'https://example.com', 'Worker']) {
  console.log(text, '->', JSON.stringify(resolveReference(model, text).target));
}
```

```text output
Queue -> {"ref":"@shop/queue:Queue"}
Queue#add -> {"ref":"@shop/queue:Queue#add"}
https://example.com -> {"url":"https://example.com"}
Worker -> undefined
```
