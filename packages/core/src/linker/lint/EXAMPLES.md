# Examples: the checks of the model

`lintModel` finds the public symbols that have no doc comment, and the tags that do not agree with the code.

## Find the gaps of the comments

<!-- example id="core/lint" runtime="none" -->

A symbol is public when a user can import it. The command `tsdocurator lint` shows the same problems.

```ts file=main.ts
import ts from 'typescript';

import { extractProgram } from '@tsdocurator/core/extractor';
import { linkModel, lintModel } from '@tsdocurator/core/linker';

// A program with one file, which is in memory.
const file = '/shop/src/index.ts';
const code = `
/**
 * Adds a job.
 * @param jop The job to add.
 */
export function add(job: string): void {}

export function clear(): void {}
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

for (const { severity, code, line, message } of lintModel(model)) {
  console.log(`${severity} ${code} at line ${line}: ${message}`);
}
```

```text output
warning unknown-param at line 6: "add" documents the parameter "jop", which the signature does not have.
warning missing-param at line 6: "add" documents some parameters, but not "job".
warning missing-doc at line 8: The public function "clear" has no doc comment.
```
