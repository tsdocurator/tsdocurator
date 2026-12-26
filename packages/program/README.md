# @altjsdoc/program

> **Status: milestone M2.** `altjsdoc` is a placeholder name.

This package reads the projects of a workspace. For each project, it loads the project's own TypeScript, makes one program from the `tsconfig.json` (or `jsconfig.json`), checks it for compile errors, and runs the extractor of `@altjsdoc/core`. A project with compile errors is not documented. Its errors are reported, and the other projects continue.

To read your first project, see [Get started](getting-started.md).

## Extract projects

```ts
import { extractProjects } from '@altjsdoc/program';

const results = await extractProjects([
  { config: 'packages/core/tsconfig.json' },
  { config: 'apps/web/tsconfig.json', includeNonExported: true },
]);

for (const result of results) {
  console.log(result.project, result.status, Object.keys(result.symbols).length);
}
```

`extractProjects` runs the projects in worker threads. Each worker keeps one program at a time. Set `workers: 0` to run in the current thread.

## TypeScript

The default is the `typescript` package of the project. To use another one, set `typescript` to a package name or a path, and `typescriptFrom` to the folder it resolves from.

TypeScript 7 has no JavaScript compiler API yet. For a project that uses only TypeScript 7, install a TypeScript with the API, for example `@typescript/typescript6`, and name it in `typescript`.

The extractor is tested with TypeScript 5.8.3 and 6.0.

## Check projects

```ts
import { runDoctor } from '@altjsdoc/program';

for (const finding of runDoctor([{ config: 'packages/core/tsconfig.json' }])) {
  console.log(finding.severity, finding.message);
}
```

`runDoctor` reports a missing TypeScript, a TypeScript with no compiler API, and compile errors, and says what to change.
