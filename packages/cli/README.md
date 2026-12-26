# @tsdocurator/cli

> **Status: milestone M11.2.**

The `tsdocurator` command, and `createModel`, the library call that reads a workspace: discovery, extraction, module trees and the linker.

To build your first site, see [Get started](getting-started.md). [How to](../../howto.md) has a short answer for each task.

## Commands

```bash
tsdocurator json [root] [--out model.json]
tsdocurator lint [root] [--strict] [--format text|json]
tsdocurator doctor [root]
tsdocurator build [root] [--out docs-out] [--version-name 1.4.0 | --channel canary]
tsdocurator create-app [root] --framework <vue|react|vanilla> [--app docs-app]
tsdocurator build [root] --app <folder> [--force]
tsdocurator upgrade-app [root] [--app docs-app]
tsdocurator i18n extract [root] [--locale fr]
tsdocurator releases [--root <folder>] [--format text|json]
tsdocurator releases build [version ...] [--root <folder>] [--out docs-out | --app <folder>]
tsdocurator serve [folder] [--port 4173]
```

| Command          | Does                                                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `json`           | Writes the linked documentation model. It validates against `@tsdocurator/core/schema/model.schema.json`.                                                                     |
| `lint`           | Prints every problem: compile errors, comment problems, workspace problems, unresolved links and the lint rules. Exits with 1 for an error, or for a warning with `--strict`. |
| `doctor`         | Checks the workspace and each config before a build, and says what to change.                                                                                                 |
| `build`          | Writes one version of the site, and keeps the versions that are in the output folder. See [Versions](../../docs/CONFIG.md#versions).                                          |
| `create-app`     | Writes a project that shows the docs in a single-page app, and that you can change. See [`@tsdocurator/app`](../app/README.md).                                               |
| `build --app`    | Writes the docs into that project. It changes only the generated files. `--force` replaces the ones that you changed.                                                         |
| `upgrade-app`    | Brings the changes of a newer template into that project, and keeps yours. Exits with 1 when a file needs a decision.                                                         |
| `i18n extract`   | Writes the translation catalog of each target locale. See [Languages](../../docs/CONFIG.md#languages).                                                                        |
| `releases`       | Lists the past releases from git, npm and GitHub, and says which ones have docs. It writes nothing.                                                                           |
| `releases build` | Builds the docs of past releases from their commits, one time each. See [Past releases](../../docs/CONFIG.md#past-releases).                                                  |
| `serve`          | Serves a built site on this computer.                                                                                                                                         |

Options for every command: `--workers <n>` (worker threads, `0` for one thread) and `--typescript <name>` (a TypeScript to use, resolved from the current folder).

In this repository, run the command with `pnpm tsdocurator <command>`.

## Library

```ts
import { createModel } from '@tsdocurator/cli';

const model = await createModel('/repo');
model.symbols['@scope/pkg:PriorityQueue#peek']?.links;
```

The options of the config file are in [`CONFIG.md`](../../docs/CONFIG.md).
