# Examples: the extraction of a project

`extractProject` reads one project in the current thread, and gives plain data back.

## List the symbols of a project

<!-- example id="program/extract" runtime="none" -->

A project that does not compile gives no error. Its `status` is `failed`, and `diagnostics` has the reasons.

```ts file=main.ts
import { extractProject } from '@tsdocurator/program';

const { status, symbols } = extractProject({
  config: '../../fixtures/npm-workspaces/packages/a/tsconfig.json',
  typescriptFrom: '.',
});
console.log(status);
for (const { kind, name } of Object.values(symbols)) console.log(kind, name);

const failed = extractProject({ config: 'no-such-tsconfig.json', typescriptFrom: '.' });
console.log(failed.status, failed.diagnostics.length > 0);
```

```text output
documented
function greet
failed true
```
