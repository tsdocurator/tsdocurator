# Examples: the symbols of a program

`extractProgram` reads the declarations of a TypeScript program, and gives plain data.

## List the symbols of a file

<!-- example id="core/extract" runtime="none" -->

The function gets the TypeScript module as an argument, so it works with the version of the project. The id of a symbol is its file and its name.

```ts file=main.ts
import ts from 'typescript';

import { extractProgram } from '@tsdocurator/core/extractor';

// A program with one file, which is in memory.
const file = '/shop/src/index.ts';
const code = `
/** A list of jobs. */
export class Queue {
  /** The number of jobs. */
  readonly size: number = 0;
  /** Adds a job. */
  add(job: string, front = false): this {
    return this;
  }
}
`;
const host = ts.createCompilerHost({});
host.getSourceFile = (name) =>
  name === file ? ts.createSourceFile(name, code, ts.ScriptTarget.ES2023, true) : undefined;
const program = ts.createProgram([file], { noLib: true }, host);
const contents = extractProgram(ts, program, { projectDir: '/shop' });

for (const { id, kind, modifiers, signatures } of Object.values(contents.symbols)) {
  const parameters = signatures?.[0]?.parameters.map(({ name, type }) => `${name}: ${type.text}`);
  console.log(kind, id, modifiers.join(' '), parameters?.join(', ') ?? '');
}
```

```text output
field src/index.ts:Queue#size readonly
method src/index.ts:Queue#add  job: string, front: boolean
class src/index.ts:Queue exported
```
