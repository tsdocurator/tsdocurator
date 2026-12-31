# <picture><source media="(prefers-color-scheme: dark)" srcset="brand/logo-dark.svg"><img src="brand/logo.svg" alt="tsdocurator" height="64"></picture>

> **Version:** `1.0.1`. The first release was `1.0.0`.

**tsdocurator** is a documentation tool for JavaScript and TypeScript monorepos, modeled after Javadoc.

The `tsdocurator` command is a small program over a set of libraries, and you can use each library alone. The libraries read the doc comments, the types and the modules of a project. They give you a typed model that you can save as JSON. Use the model in a linter, an IDE plugin, a code generator or your own renderer.

```ts
import { createModel } from '@tsdocurator/cli';

const model = await createModel('.');
for (const symbol of Object.values(model.symbols)) {
  console.log(symbol.kind, symbol.id, symbol.source.file);
}
```

## How it reads code

tsdocurator reads the code through the compiler, as TypeDoc does. For each project, it makes one TypeScript program with the TypeScript of the project. It reads each symbol, type and link from the checker of that program. It does not document a project with compile errors.

## What it documents

- **Libraries** (`packages/`, `modules/`): the public API. tsdocurator follows the entry points in `exports` and the barrel files (`index.ts`) of the folders.
- **Applications** (`apps/`, `app/`): the source by folder, with no change of the config. Components, HTTP endpoints (with OpenAPI), routes and commands come after alpha, through plugins.
- **Resources:** READMEs, guides, plans, conventions and other Markdown files, with their images and videos.

## What it generates

By default, tsdocurator makes a **static site** of plain HTML, CSS and JavaScript, with one HTML file for each page, as Javadoc does. The site has:

- API pages, a class hierarchy, "Use" pages, an A–Z index and a list of deprecated symbols
- The examples, as source. With a runner server of your own, a reader can change an example and run it
- A copy button on each block of code and each signature
- Translations of all text, with ICU messages
- A design system that you can replace: fonts, colors, icons and animations. A reader can set the colors (light, dark or system), high contrast, liquid glass, the text size, the accent and more
- Search, and the docs of each version with a version picker. A command builds the docs of past releases from their git tags
- A landing page of your own, and a sign-in for the pages that are not public. A server of your own gives those pages, only to a reader with a valid token
- Browser modules of [WebKrnl](https://github.com/tonyoruovo/WebKrnl)

tsdocurator can also write a **framework project** (Vue, React, Svelte, Astro, Angular or plain TypeScript). You change its code, and build it into a single-page app.

[`docs/DESIGN.md`](docs/DESIGN.md) describes the visual design. Its source is the [design deck](https://claude.ai/artifact/EKHP32qqxau9XEgTLbToGc).

## Start here

- [**How to**](howto.md) has a short answer for each task, from the first site to a CI job.
- [**Get started with the command**](packages/cli/getting-started.md) makes a small library and its docs.

Each package has a README and a guide:

| Package                                                              | Does                                                                  | Guide                                                |
| -------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------- |
| [`@tsdocurator/cli`](packages/cli/README.md)                         | The `tsdocurator` command, and the model of a workspace in one call   | [Start](packages/cli/getting-started.md)             |
| [`@tsdocurator/core`](packages/core/README.md)                       | The model, the comment parser, the extractor, the linker, the plugins | [Start](packages/core/getting-started.md)            |
| [`@tsdocurator/program`](packages/program/README.md)                 | Reads projects with their own TypeScript                              | [Start](packages/program/getting-started.md)         |
| [`@tsdocurator/workspace`](packages/workspace/README.md)             | Finds the projects, their roles and their module trees                | [Start](packages/workspace/getting-started.md)       |
| [`@tsdocurator/resources`](packages/resources/README.md)             | Finds documents and examples, and renders Markdown                    | [Start](packages/resources/getting-started.md)       |
| [`@tsdocurator/site`](packages/site/README.md)                       | Makes the static site                                                 | [Start](packages/site/getting-started.md)            |
| [`@tsdocurator/theme`](packages/theme/README.md)                     | The design system: tokens, CSS, fonts and icons                       | [Start](packages/theme/getting-started.md)           |
| [`@tsdocurator/app`](packages/app/README.md)                         | Makes a framework project that shows the docs, which you can change   | [Start](packages/app/getting-started.md)             |
| [`@tsdocurator/runner-protocol`](packages/runner-protocol/README.md) | How a site asks a server to run an example                            | [Start](packages/runner-protocol/getting-started.md) |
| [`@tsdocurator/runner`](packages/runner/README.md)                   | A server for the examples, for your own computer                      | [Start](packages/runner/getting-started.md)          |
| [`@tsdocurator/protected`](packages/protected/README.md)             | A server that gives protected pages only to signed-in readers         | [Start](packages/protected/getting-started.md)       |

## Documents

| Document                                       | Contents                                                      |
| ---------------------------------------------- | ------------------------------------------------------------- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Packages, plugins, pipeline, model, site, protocols           |
| [`docs/DESIGN.md`](docs/DESIGN.md)             | The visual design of the generated site                       |
| [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md)   | Code and naming conventions                                   |
| [`docs/DOC-COMMENTS.md`](docs/DOC-COMMENTS.md) | JS/TSDoc: a manifesto and a convention for doc comments       |
| [`docs/CONFIG.md`](docs/CONFIG.md)             | The config file: formats, VS Code completion, options         |
| [`docs/WEBKRNL.md`](docs/WEBKRNL.md)           | How WebKrnl uses tsdocurator, and the comparison with TypeDoc |

When `ARCHITECTURE.md` and `DESIGN.md` disagree, `ARCHITECTURE.md` is right.

The plan, the decisions, the risks and the steps of a release are internal documents. A number such as `Q-45`, `P-030` or `R-06` in a comment or in a document is the number of an entry there.

## Development

The repository is a [pnpm](https://pnpm.io) workspace. It needs Node 22.18 or later and pnpm 11.

```bash
pnpm install
```

Run every check: the type check, lint, formatting, the model schema, the tests and the fixtures.

```bash
pnpm check
```

`pnpm self:docs` builds the docs of tsdocurator itself in `.docs/tsdocurator/`, and serves them. `pnpm build` makes the `dist` folder of each package for a release.

Run tsdocurator on a workspace with `pnpm tsdocurator json <root>`, `pnpm tsdocurator lint <root>` or `pnpm tsdocurator doctor <root>` (see [`packages/cli/README.md`](packages/cli/README.md)).

`pnpm typecheck` uses TypeScript 7 (`tsc`). `pnpm typecheck:ts6` uses TypeScript 6 (`tsc6`), the version with the compiler API that tsdocurator uses. The fixture check skips the package managers that are not installed. See [`fixtures/README.md`](fixtures/README.md).

## License

[ISC](LICENSE). The icons of a site belong to their owners ([`packages/theme`](packages/theme/README.md)).
