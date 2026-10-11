# @altjsdoc/cli

> **Status: milestone M4.** `altjsdoc` is a placeholder name.

The `altjsdoc` command, and `createModel`, the library call that runs the whole pipeline: discovery, extraction, module trees and the linker.

## Commands

```bash
altjsdoc json [root] [--out model.json]
altjsdoc lint [root] [--strict] [--format text|json]
altjsdoc doctor [root]
```

| Command  | Does                                                                                                                                                                          |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `json`   | Writes the linked documentation model. It validates against `@altjsdoc/core/schema/model.schema.json`.                                                                        |
| `lint`   | Prints every problem: compile errors, comment problems, workspace problems, unresolved links and the lint rules. Exits with 1 for an error, or for a warning with `--strict`. |
| `doctor` | Checks the workspace and each config before a build, and says what to change.                                                                                                 |

Options for every command: `--workers <n>` (worker threads, `0` for one thread) and `--typescript <name>` (a TypeScript to use, resolved from the current folder).

In this repository, run the command with `pnpm altjsdoc <command>`.

## Library

```ts
import { createModel } from '@altjsdoc/cli';

const model = await createModel('/repo');
model.symbols['@scope/pkg:PriorityQueue#peek']?.links;
```

The configuration file and the `build` command come in milestone M5.
