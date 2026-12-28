# Examples: `@tsdocurator/program`, the program of a project

The TypeScript program of a project, made from its own `tsconfig.json` with its own TypeScript.

## Make the program of a project

<!-- example id="program/create" runtime="none" -->

`createProjectProgram` does not throw when the code has errors. It gives them back, so the caller decides if the project gets docs.

```ts file=main.ts
import { createProjectProgram, loadTypeScript } from '@tsdocurator/program';

const { ts } = loadTypeScript({ from: '.' });
const config = '../../fixtures/npm-workspaces/packages/a/tsconfig.json';
const { program, diagnostics } = createProjectProgram(ts, config);

console.log('errors:', diagnostics.length);
console.log('source files:', program.getRootFileNames().length);
```

```text output
errors: 0
source files: 1
```
