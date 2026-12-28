# Examples: the TypeScript of a project

tsdocurator uses the TypeScript that a project has, so the docs show the types as its compiler does.

## Load TypeScript, and say what is missing

<!-- example id="program/typescript" runtime="none" -->

`code` is `not-found` or `no-compiler-api`. TypeScript 7 has no compiler API for JavaScript yet, so a project with only TypeScript 7 needs a second package.

```ts file=main.ts
import { loadTypeScript, TypeScriptLoadError } from '@tsdocurator/program';

console.log(typeof loadTypeScript({ from: '.' }).ts.createProgram);

try {
  loadTypeScript({ from: '.', typescript: 'not-installed' });
} catch (error) {
  if (!(error instanceof TypeScriptLoadError)) throw error;
  console.log(error.name, error.code);
}
```

```text output
function
TypeScriptLoadError not-found
```
