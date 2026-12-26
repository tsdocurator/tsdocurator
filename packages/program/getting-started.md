# Get started with @altjsdoc/program

> `altjsdoc` is a placeholder name. The packages are not published yet, so this guide works in a clone of the repository. To make the clone ready, see [Set up the repository](../../howto.md#set-up-the-repository).

In this guide you check a TypeScript project, and read its public symbols.

## Write a script

Save this file as `packages/program/start.ts`. Git ignores it. The script reads a small project of the repository, `fixtures/npm-workspaces/packages/a`.

```ts file=start.ts
import { extractProject, runDoctor } from '@altjsdoc/program';

const project = { config: '../../fixtures/npm-workspaces/packages/a/tsconfig.json' };

for (const { severity, message } of runDoctor([project])) {
  console.log(`${severity}: ${message}`);
}

const { status, symbols } = extractProject(project);
console.log(status);
for (const symbol of Object.values(symbols)) {
  console.log(symbol.kind, symbol.name);
}
```

## Run it

```bash
cd packages/program
node start.ts
```

```text output
ok: Ready: TypeScript 6.0.3, 1 source files.
documented
function greet
```

## What happened

- `runDoctor` checks that the project has a TypeScript with the compiler API, and that the project has no compile error.
- `extractProject` makes one TypeScript program from the config, and reads the symbols from the type checker.
- The status is `documented`. For a project with a compile error, the status is `failed`, and `diagnostics` has the errors.

## Next steps

- To read many projects at the same time, use `extractProjects`. It runs them in worker threads.
- To name the TypeScript to use, set `typescript` and `typescriptFrom`. The [README](README.md#typescript) says when you need it.
- To find the projects of a monorepo first, use [`@altjsdoc/workspace`](../workspace/getting-started.md).
