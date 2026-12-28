# Examples: the values of constants

`evaluate` reads the value of an expression with no run of the code. A value that it cannot know is `undefined`.

## Read the value of a constant

<!-- example id="core/evaluate" runtime="none" -->

The function reads literals, arrays, objects, the members of enums and the names of other constants. A call has no value here, because the code does not run.

```ts file=main.ts
import ts from 'typescript';

import { evaluate } from '@tsdocurator/core/extractor';

// A program with one file, which is in memory.
const file = '/shop/src/index.ts';
const code = `
enum Mode { Slow, Fast }
const delays = [1, 2, 4];
export const LIMITS = { jobs: 10, delays, mode: Mode.Fast } as const;
export const NOW = Date.now();
`;
const host = ts.createCompilerHost({});
host.getSourceFile = (name) =>
  name === file ? ts.createSourceFile(name, code, ts.ScriptTarget.ES2023, true) : undefined;
const program = ts.createProgram([file], { noLib: true }, host);

for (const statement of program.getSourceFile(file)?.statements ?? []) {
  if (!ts.isVariableStatement(statement)) continue;
  for (const { name, initializer } of statement.declarationList.declarations) {
    if (initializer === undefined) continue;
    console.log(
      name.getText(),
      JSON.stringify(evaluate(ts, program.getTypeChecker(), initializer)),
    );
  }
}
```

```text output
delays [1,2,4]
LIMITS {"jobs":10,"delays":[1,2,4],"mode":1}
NOW undefined
```
