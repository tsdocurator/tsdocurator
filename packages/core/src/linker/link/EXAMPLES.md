# Examples: the linker

`linkModel` joins the data of all projects into one model, in which each symbol has a page.

## Link the comments of a project

<!-- example id="core/link" runtime="none" -->

The linker needs no compiler. A reference that it cannot find has no target, and it becomes a problem of the model.

```ts file=main.ts
import ts from 'typescript';

import { extractProgram } from '@tsdocurator/core/extractor';
import { linkModel } from '@tsdocurator/core/linker';

// A program with one file, which is in memory.
const file = '/shop/src/index.ts';
const code = `
/** A list of jobs. See {@link Queue#add} and {@link Worker}. */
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

for (const [ref, { page, links }] of Object.entries(model.symbols)) {
  console.log(ref, 'is on the page', page.name);
  for (const { text, target } of links) console.log('  ', text, '->', target?.ref ?? 'nothing');
}
for (const { code, line, message } of model.diagnostics) console.log(code, line, message);
```

```text output
@shop/queue:Queue is on the page Queue
   Queue#add -> @shop/queue:Queue#add
   Worker -> nothing
@shop/queue:Queue#add is on the page Queue
unresolved-link 2 The reference "Worker" does not resolve to a symbol, a module or a web address.
```
