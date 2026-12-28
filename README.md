# <picture><source media="(prefers-color-scheme: dark)" srcset="brand/logo-dark.svg"><img src="brand/logo.svg" alt="tsdocurator" height="64"></picture>

> **Status: in development.** The milestones up to M12 are built ([`docs/MILESTONES.md`](docs/MILESTONES.md)). The packages are not published yet. Open questions are in [`docs/OPEN-QUESTIONS.md`](docs/OPEN-QUESTIONS.md).

**tsdocurator** is a documentation tool for JavaScript and TypeScript monorepos, modeled after Javadoc.

It is a dev tool with a library at its core. Like `ffmpeg` is a CLI over the `libav*` libraries, and like the `javadoc` command sits on the `jdk.javadoc` module and its `jdk.javadoc.doclet` package, the `tsdocurator` CLI is a thin layer over libraries you can use on their own: read a project's doc comments, types, modules and framework surfaces as a typed, serializable model, and use it in a linter, an IDE plugin, a code generator or your own renderer.

```ts
import { createModel } from '@tsdocurator/cli';

const model = await createModel('.');
for (const symbol of Object.values(model.symbols)) {
  console.log(symbol.kind, symbol.id, symbol.source.file);
}
```

## How it reads code

tsdocurator is **program-first**, like TypeDoc: it creates one TypeScript program per project with the project's own TypeScript compiler API, and reads every symbol, type and link from the checker that type-checks the project. A project with compile errors is not documented. Its design follows **Javadoc**: the element and doc-tree models, doclets, taglets, doclint and the `Class#member(Type)` reference syntax.

## What it documents

- **Libraries** (`packages/`, `modules/`): the public API, following `exports` entry points and the barrel files (`index.ts`) in subdirectories.
- **Applications** (`apps/`, `app/`): their source by folder now, with no config changes; components, HTTP endpoints (including OpenAPI), routes and commands after alpha, through plugins.
- **Resources:** READMEs, architecture notes, plans, roadmaps, milestones, conventions, tutorials, with their images and videos.

## What it generates

By default, a **static multi-page site** in vanilla HTML, CSS and JavaScript (one HTML file per page), like Javadoc's HTML output. It has:

- API pages, hierarchy and "Use" pages, an A–Z index and a deprecated list
- Examples placed in the pages as source; with a runner server you supply, readers can edit and run them
- Internationalization and localization of all text, with ICU messages
- Theming from a replaceable design system (fonts, colors, icons, animations), and reader options: light, dark or system colors, high contrast, liquid glass, text size, accent and more
- Search, and versioned docs with a version picker. A command builds the docs of past releases from their git tags.
- A landing page of your own, and a sign-in for the pages that are not public. A server that you supply gives those pages, only to a reader with a valid token
- Plumbing from [WebKrnl](https://github.com/tonyoruovo/WebKrnl)

It can also create a **separate framework project** (Vue, React, Svelte, Astro, Angular or plain TypeScript) that you edit and build yourself into a single-page app. SSR and prerender plugins are possible for both.

The visual design is in the [design deck](https://claude.ai/artifact/EKHP32qqxau9XEgTLbToGc), summarized in [`docs/DESIGN.md`](docs/DESIGN.md).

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

| Document                                           | Contents                                                      |
| -------------------------------------------------- | ------------------------------------------------------------- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)     | Packages, plugins, pipeline, model, site, protocols           |
| [`docs/DESIGN.md`](docs/DESIGN.md)                 | The visual design of the generated site                       |
| [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md)       | Code and naming conventions                                   |
| [`docs/DOC-COMMENTS.md`](docs/DOC-COMMENTS.md)     | JS/TSDoc: a manifesto and a convention for doc comments       |
| [`docs/ASSUMPTIONS.md`](docs/ASSUMPTIONS.md)       | Assumptions the design rests on                               |
| [`docs/RISKS.md`](docs/RISKS.md)                   | What could fail in production, and mitigations                |
| [`docs/ALTERNATIVES.md`](docs/ALTERNATIVES.md)     | Three alternative architectures, compared                     |
| [`docs/PROPOSALS.md`](docs/PROPOSALS.md)           | Design proposals and their status                             |
| [`docs/MILESTONES.md`](docs/MILESTONES.md)         | Milestones and exit criteria                                  |
| [`docs/OPEN-QUESTIONS.md`](docs/OPEN-QUESTIONS.md) | Open and decided questions                                    |
| [`docs/NAMES.md`](docs/NAMES.md)                   | How the project got its name                                  |
| [`docs/BUGS.md`](docs/BUGS.md)                     | Known bugs                                                    |
| [`docs/FIXES.md`](docs/FIXES.md)                   | Fixes, each linked to a bug                                   |
| [`docs/CONFIG.md`](docs/CONFIG.md)                 | The config file: formats, VS Code completion, options         |
| [`docs/RELEASING.md`](docs/RELEASING.md)           | How to push, release and publish                              |
| [`docs/WEBKRNL.md`](docs/WEBKRNL.md)               | How WebKrnl uses tsdocurator, and the comparison with TypeDoc |

Precedence when documents disagree: a decision in `OPEN-QUESTIONS.md` > an accepted proposal in `PROPOSALS.md` > `ARCHITECTURE.md` > `DESIGN.md`.

## Development

The repository is a [pnpm](https://pnpm.io) workspace. It needs Node 22.18 or later and pnpm 11.

```bash
pnpm install
```

Run every check: the type check, lint, formatting, the model schema, the tests and the fixtures.

```bash
pnpm check
```

`pnpm self:docs` builds the docs of tsdocurator itself in `.docs/tsdocurator/`, and serves them. `pnpm build` makes the `dist` folder of each package for a release ([`docs/RELEASING.md`](docs/RELEASING.md)).

Run tsdocurator on a workspace with `pnpm tsdocurator json <root>`, `pnpm tsdocurator lint <root>` or `pnpm tsdocurator doctor <root>` (see [`packages/cli/README.md`](packages/cli/README.md)).

`pnpm typecheck` uses TypeScript 7 (`tsc`). `pnpm typecheck:ts6` uses TypeScript 6 (`tsc6`), the version with the compiler API that tsdocurator uses. The fixture check skips the package managers that are not installed; see [`fixtures/README.md`](fixtures/README.md).

## License

[ISC](LICENSE). The icons of a site belong to their owners ([`packages/theme`](packages/theme/README.md)).
