# Architecture

> **Status: revision 5 (2026-10-11).** Revision 5 makes tsdocurator **program-first**: it builds one TypeScript program per project through the compiler API and reads the model from the checker that already ran, as TypeDoc does. It replaces the declaration-first design of revision 4 (no declaration emit, no native parser, no own binder). The numbers of decisions (`Q-nn`, `R5-n`), assumptions (`A-nn`), risks (`R-nn`) and proposals (`P-nnn`) are numbers of entries in the internal documents of the project. Names follow [`CONVENTIONS.md`](CONVENTIONS.md).

## 1. Goals

1. **A dev tool with a library at its core.** Like `ffmpeg` (a CLI over the `libav*` libraries) and like Javadoc (the `javadoc` command over the `jdk.javadoc` module and its `jdk.javadoc.doclet` package), tsdocurator is a set of libraries first. The CLI is a thin layer over them. A developer can use the libraries alone to read the docs and types of a project, for a linter, an IDE plugin, a code generator or their own renderer.
2. **Javadoc is the model.** Javadoc is a mature tool with decades of use, and most code doc tools draw from it. tsdocurator follows Javadoc's design (its element and doc-tree APIs, doclets, taglets, doclint, reference syntax), not TSDoc's or API Extractor's. JSDoc and TSDoc tags are still read, because existing code uses them. **(P-030)**
3. **Program-first.** One TypeScript program per project, created through the project's TypeScript compiler API. The checker that type-checks the project is the same one that answers every question about symbols, types and links. One compiler pass, no homemade binder. **(P-031)**
4. **Clean projects only.** A project with compile errors is not documented; its errors are shown instead.
5. **Monorepos are the normal case**, including the split between libraries (`packages/`, `modules/`) and applications (`apps/`, `app/`).
6. **The default output is a static multi-page site** (like Javadoc): one vanilla HTML file per page, so the pages load fast from a local or static host.
7. **Framework projects as an option.** tsdocurator can also write a separate, editable bundler project (Vite or other) for Vue, React, Svelte, Astro or Angular, which the user builds into a **single-page app**. SSR and prerender plugins can change either output.
8. **Easy to restyle.** Fonts, colors, icons and animations come from one replaceable design system.
9. **A complete docs site:** examples that run on a server the user supplies, i18n and l10n of all text, theming, search, navigation by package, entry point and barrel, resources, versioned docs, optional landing page and sign-in.

### Non-goals (for now)

- Languages outside the JavaScript ecosystem as *documented* languages. (The runner protocol is language-neutral, so servers may be written in any language.)
- A hosted service.
- A long-running language-server or daemon architecture (it was an option, and the owner rejected it).
- Compiling or running examples. Example code is shown as source; a server the user supplies compiles and runs it (§14, §15).

## 2. Javadoc as the model

### 2.1 Mapping

| Javadoc (JDK)                                 | tsdocurator                                     |
| --------------------------------------------- | -------------------------------------------- |
| module `jdk.javadoc`                          | the `@tsdocurator/*` libraries                  |
| `javax.lang.model.element` (`Element`, `TypeElement`) | `@tsdocurator/core/model` (`ITypeData`, `IJSModule`, `IPackage`) |
| `com.sun.source.doctree` (`DocCommentTree`, `BlockTagTree`, `InlineTagTree`) | `@tsdocurator/core/doctree` (the comment tree: block and inline nodes) |
| `jdk.javadoc.doclet` (`Doclet`, `DocletEnvironment`, `Taglet`) | `@tsdocurator/core/doclet` (`IGenerator`, `IDocModel`, `ITagDefinition`) |
| `javax.tools.DocumentationTool`               | `build(config)`, `run(argv)` in `@tsdocurator/cli` |
| `-Xdoclint`                                   | `tsdocurator lint`                              |
| the standard doclet (HTML output)             | `@tsdocurator/site`                             |
| `javac`'s front end and `Elements` / `Types` utilities | the project's TypeScript program and its checker |
| `{@link package.Class#member(Type)}`          | `{@link @scope/pkg/path:Class#member(Type)}` (§7.1) |

The names in the planning discussion (`IJSDoc`, `BlockJSDoc`, `InlineJSDoc`, `JSDocParser`, `createTypeInfo`) illustrate the *idea* of library use. They are not a fixed API. The API is designed in M1–M4.

### 2.2 Which Javadoc features to copy

Recommendation (**P-022**):

| Javadoc feature                       | tsdocurator                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------- |
| Doclets                               | Generator plugins                                                         |
| Taglets                               | Tag plugins                                                               |
| `-Xdoclint`                           | `tsdocurator lint`: missing docs, broken links, unknown tags                 |
| `overview.html`                       | The root README, or the configured landing page                           |
| `package.html` / `package-info.java`  | The package README and `@packageDocumentation`                            |
| Module docs                           | `@module` / `@fileoverview` in a barrel or entry point                    |
| Deprecated list                       | Yes, per package and for the whole site                                   |
| Index of all symbols (A–Z)            | Yes                                                                       |
| Class hierarchy tree                  | Yes: `extends` and `implements` trees                                     |
| "Use" pages                           | Yes: where a type is used (parameters, returns, heritage, members)        |
| `@since`, `@version`, `@author`       | Yes; `@since` gets a "new in version" filter (works with versioned docs, §16) |
| `{@code}`, `{@literal}`, `{@value}`, `{@linkplain}`, `{@inheritDoc}`, `{@summary}`, `{@index}` | Yes, as built-in tags (plus the JSDoc and TSDoc equivalents) |
| Reference syntax `Class#member(Type)` | Yes (§7.1)                                                                |
| Serialized form                       | No (Java-specific)                                                        |
| Javadoc command-line flags            | No copies. Config first; CLI flags override config keys with our own names. |

## 3. Packages

All packages are in the scope `@tsdocurator`. The repository is a pnpm workspace.

| Package                          | Purpose                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `@tsdocurator/core`                 | Model, comment tree and parser, extractor (on the checker), linker, plugin SPI. Subpaths: `/model`, `/doctree`, `/doclet`, `/plugin` |
| `@tsdocurator/program`              | Loads the project's TypeScript, creates one program per project, runs projects one at a time or in worker processes, releases each program after use |
| `@tsdocurator/workspace`            | Workspace discovery, project roles, module tree                                             |
| `@tsdocurator/resources`            | Resources, assets, examples (`*.example.md`, `EXAMPLES.md`, `@example`)                      |
| `@tsdocurator/i18n`                 | Extraction and loading of content translation catalogs                                      |
| `@tsdocurator/runner-protocol`      | The runner protocol: message schema, fixtures, conformance runner, client                   |
| `@tsdocurator/runner`               | The reference server of the runner protocol                                                 |
| `@tsdocurator/protected`            | The reference content server of the protected pages, its rules (OpenAPI) and a check for other servers (§9.4) |
| `@tsdocurator/site`                 | The default generator: the static multi-page site                                          |
| `@tsdocurator/theme`                | The default design system: tokens, CSS, icons, fonts, components                            |
| `@tsdocurator/cli`                  | `tsdocurator build | json | lint | serve | i18n | create-app | doctor`, the config loader and its JSON Schema |
| `@tsdocurator/plugin-*`             | Optional plugins (§4)                                                                       |
| `@tsdocurator/app`                  | The templates of framework projects, their client, and the writer of the generated zone (§18) |

## 4. Plugins

A plugin is an object with a name and one or more *hooks* **(P-013)**. The config lists plugins by package name or path. Plain TypeScript and JavaScript projects need **no plugins**. There is **one input path**: the program.

| Plugin kind      | Hook (draft)                                    | Built in                                                   | As plugins (examples)                                   |
| ---------------- | ----------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------- |
| Workspace        | find projects, read their manifests              | pnpm, npm, yarn classic, yarn berry (node_modules and PnP), bun, TypeScript project references | Nx, Rush, Lerna, Deno workspaces              |
| Program provider | create the program for a project                 | the project's TypeScript (`.ts .tsx .mts .cts .js .jsx .mjs .cjs`) | Vue (through `@vue/language-core`, the way `vue-tsc` builds its program), Svelte, Astro (after alpha) |
| Surface          | read framework meaning (decorators, calls) into surfaces | none                                             | Angular, NestJS, Vue, React, TypeORM, Lit (after alpha) |
| Tag              | parse and render a custom tag (a taglet)        | Javadoc tags, plus the JSDoc and TSDoc tags in use         | `@openapi`, `@route`, project tags                      |
| Resource format  | turn a file into resource content                | Markdown                                                   | MDX, HTML, Jupyter notebooks, AsciiDoc                  |
| Spec             | read an external spec into the model             | none                                                       | OpenAPI, AsyncAPI, GraphQL SDL                          |
| Model format     | import or export another model format            | none                                                       | API Extractor `.api.json`, TypeDoc JSON                 |
| Generator        | turn the model into output (a doclet)            | `@tsdocurator/site`                                           | Markdown, JSON, framework projects                      |
| Runner transport | carry runner protocol messages                   | WebSocket, HTTP + SSE                                      | WebTransport                                            |
| Theme            | provide or extend the design system              | `@tsdocurator/theme`                                          | user design systems, icon sets                          |

## 5. Pipeline

```text
config ─► 1 Discover ─► 2 Program ─► 3 Diagnose ─► 4 Extract ─► 5 Comments ─► 6 Link ─► IDocModel ─► 7 Generate ─► 8 Write
          workspace,    one TS        errors stop   exported     doctree +     checker   (JSON,       generator
          roles         program per   the project   symbols via  tag plugins   resolves  schema'd)    plugin
                        project       (clean only)  the checker               references
```

1. **Discover** projects with workspace plugins; give each a *role* (§6.2).
2. **Program** (`@tsdocurator/program`, **P-031**). For each project, create one TypeScript program from its `tsconfig.json` (or `jsconfig.json`) with the project's TypeScript (§20). Nothing is emitted; `noEmit` does not matter. Framework projects use a program-provider plugin.
3. **Diagnose.** Collect the program's errors. A project with errors is **not documented**; the build lists its errors and continues with the other projects. Links into it become unresolved.
4. **Extract** with the checker that ran in step 3: walk the exports of each entry point and barrel, and read every symbol's kind, modifiers, signature, type parameters, heritage, members, overloads, decorators, parameter defaults and source position. Types are printed **as written** in the source where they are annotated; inferred types come from the checker, keeping alias names where TypeScript can name them.
5. **Parse comments** into the comment tree: Javadoc tags, the JSDoc and TSDoc tags in use, and tag plugins.
6. **Link** `{@link}`, `{@linkplain}`, `@see`, `{@inheritDoc}` and every type reference, **through the checker** (no separate resolver). Choose canonical pages; make translation keys. A reference the checker cannot resolve is a diagnostic.
7. **Generate** with a generator plugin (default: the site).
8. **Write files.** `tsdocurator json` stops after step 6 and writes the model.

After step 6 the program is released, so only one program is in memory per worker (§20).

**How links resolve (M4).** The checker resolves links during step 4, while the program exists. The extractor lists every reference with its place, and the linker (step 6, with no compiler) resolves the rest. It tries, in order: an import path in the module trees, a web address, the current class (`#member`), the exports of the current file, a unique top-level name in the project, then in the workspace. A parameter list (`format(string)`) or a TSDoc overload number picks a signature. A reference that nothing resolves is an `unresolved-link` diagnostic, and two or more candidates give `ambiguous-link`.

**Inherited docs (M4).** `{@inheritDoc}` copies the comment of the named symbol, or of the overridden member when no symbol is named. A member with no comment that overrides or implements a documented member inherits its comment, as in Javadoc. Block tags that the member does not have (`@param`, `@returns` and others) come from the source.

## 6. Workspace

### 6.1 Package managers

Built in: **pnpm** (the default, and what this repository uses), **npm**, **yarn classic**, **yarn berry**, **bun**. All but pnpm use the `workspaces` field of `package.json`, so supporting them costs little. Yarn berry with Plug'n'Play has no `node_modules`; module resolution must go through `.pnp.cjs`. Nx, Rush, Lerna and Deno workspaces are plugins. Turborepo needs no plugin because it uses the package manager's workspace. **(P-023)**

### 6.2 Project roles

A monorepo mixes libraries and applications **(P-012)**:

| Role          | Typical folders                     | What is documented                                                         |
| ------------- | ----------------------------------- | -------------------------------------------------------------------------- |
| `library`     | `packages/`, `modules/`, `libs/`    | The public API: `exports` entry points and the barrels they reach          |
| `application` | `apps/`, `app/`                     | Its source by folder (nothing is "public"). Its `tsconfig.json` is used as it is. Surfaces come after alpha (§8). |
| `tool`        | any, with a `bin` field             | Like an application; CLI commands after alpha                              |
| `ignored`     | `e2e/`, `fixtures/`, `examples/`    | Nothing                                                                    |

The role comes from, in order: the config; a workspace plugin (Nx `projectType`); the folder convention above; then hints (`private: true` with no `exports`, framework dependencies, a `bin` field).

### 6.3 Module tree and navigation

Recommendation **(P-024)**:

- **Two sidebar views.**
  - *Imports* (default for libraries): package → public entry points (the subpaths of `exports`, mapped back to their source files) → the barrels each one reaches, nested by folder.
  - *Files* (default for applications): the source folders as they are on disk. Folders without a barrel show as *directory* nodes.
- **Barrels.** The default barrel names are `index.{ts,tsx,mts,cts,js,jsx,mjs,cjs}`, and the config can add names (`mod.ts` for Deno). Any file that has only re-exports also counts as a barrel.
- **Internal barrels** (not reachable from `exports`) are hidden in *Imports*, shown in *Files* with an `internal` badge, and controlled by the option `visibility` (built in M12). `all`, the default, shows also the symbols that only the package itself uses. `public` shows what the entry points export, with no `@internal` symbol. The filter works on the model before the site is planned, so no page, search index or card has the other symbols.
- **Module pages (B-003).** Every module of the *Imports* view has a page: the entry points, and the barrels that they reach. The page has the file overview, the barrels under the module, and every symbol that the module exports, with a link to the page of the symbol. A project with no entry points, such as an application, shows its *Files* view in the same place, without the files that export nothing and have no overview. The name of a barrel is its folder, relative to the module above it.
- **Canonical page.** A symbol's page sits at the import path a user should write: the shallowest public entry point that exports it. A `@canonical` tag or the config can override this. The page lists the other paths under "Also exported from". For a symbol that no entry point exports (applications, internal code), the page sits at the nearest barrel above its declaration that exports it, else at its file. An `export * as name` gives a page such as `text.padStart` on the entry point, before any barrel.
- **Re-exports** (`export *`, `export { a as b }`, `export * as ns`) are followed through the checker; conflicts and cycles are reported.
- **Mapping `exports` to source.** `exports` points at built files (`./dist/index.js`). The program maps them back to source through the `tsconfig.json` (`rootDir` → `outDir`); when `rootDir` is not set, the source root is the folder that all source files share. A `development` or `source` condition that names the source file is tried first. A wildcard target with no code extension (an asset folder such as `./fixtures/*`) that matches nothing is skipped. Declaration maps and a config mapping are not used yet.
- **Projects and configs (M3).** A project is a package. It uses the `tsconfig.json` or `jsconfig.json` in its folder, else in the nearest parent folder, so several packages can share one config (WebKrnl has one root config for 20 packages). The config is extracted once, and each module tree reads only the files in the folder of its project.
- **Test files (M3).** The module tree leaves out `**/test/**`, `**/tests/**`, `**/__tests__/**`, `**/*.spec.*` and `**/*.test.*` by default, because a `tsconfig.json` often includes tests.
- **Module ids (M3).** An entry point has its import path as id (`@scope/pkg/collections`). A file has the package name and its path (`@scope/pkg/src/text/index.ts`). A folder has the same form with a `/` at the end.

## 7. The model

The model is plain, serializable data with a versioned JSON Schema **(P-001)**. It follows Javadoc's element model, not API Extractor's. Other formats (API Extractor `.api.json`, TypeDoc JSON) are export or import plugins.

Draft shapes:

```ts
interface IDocModel { schemaVersion; projects; modules; symbols; surfaces; resources; diagnostics }
interface IProject  { name; version; role: TProjectRole; readme?; modules: TModuleId[]; surfaces: SurfaceId[]; status: 'documented' | 'failed' }
interface IJSModule { id; project; importPath?; sourceFile; kind: 'entry' | 'barrel' | 'file' | 'directory'; visibility; doc?; exports; children }
interface ITypeData { id: TSymbolRef; name; kind: TSymbolKind; modifiers: TModifier[]; signature: ISignature; decorators: IDecoratorUsage[];
                      typeParameters?; heritage?; members?; overloads?; doc?; source; canonicalModule; alsoExportedFrom; since? }
interface IParameter { name; type; optional; defaultValue?: string; doc? }    // defaults come from the source
interface IDecoratorUsage { decorator: TSymbolRef; args: IArgValue[] }
```

### 7.1 Symbol references (Javadoc style)

Ids and `{@link}` targets use one syntax, modeled on Javadoc's `module/package.Class#member(Type)` **(P-030)**:

```text
<import path>:<Name>[.<Nested>]#<member>[(<Type>, <Type>)]

@strata/core/collections:PriorityQueue
@strata/core/collections:PriorityQueue#enqueue(T)
#enqueue                       (a member of the current class, as in Javadoc)
PriorityQueue#peek             (resolved from the current module's scope, as in Javadoc)
```

- The parameter list picks one overload, as in Javadoc. Without it, the link goes to the first overload.
- For compatibility, `{@link}` also accepts JSDoc namepaths (`module:foo~Bar#baz`) and TSDoc declaration references (`@scope/pkg!Bar#baz`). They are converted to the Javadoc form, and `tsdocurator lint` can suggest the change.
- **Grammar (fixed in M1, 2026-10-11).** The full grammar is in the file overview of `packages/core/src/doctree/reference/reference.ts`. In short:
  - The import path ends at the `:` outside quotes and nested parts. Only one such `:` is allowed, after an optional scheme such as `node:`, which stays in the path: `node:fs:readFile`.
  - `@scope/pkg:` with nothing after the colon refers to the module itself.
  - `default` is the name of a default export.
  - A name that is not an identifier is quoted, with `\"` and `\\` as escapes: `"my-name"`.
  - A member can be a computed key in brackets: `Iterable#[Symbol.iterator]`.
  - Parameter types are kept as written. Commas inside `<>`, `()`, `[]` and `{}` do not split them: `Foo#bar(Map<string, number>)`.
  - A parameter list after the last name picks an overload of a function: `format(string)` (added in M4).
  - In `{@link}`, the target ends at a `|` (TSDoc) or at the first space outside the parameter list (Javadoc and JSDoc). The rest is the label.
  - A TSDoc reference keeps its numeric overload selector (`:1`, `:member(1)`) as an overload number. The Javadoc form has no overload number, so `formatReference` drops it.

**Symbol kinds:** package, module (TS), module (JS), directory, namespace, class, interface, type alias, enum, enum member, function, method, generator, constructor, accessor, field, parameter, variable, type parameter, decorator, keyword, array, object, union. Surfaces add (after alpha): component, endpoint, route, command. **Modifiers:** private, protected, public, static, readonly, abstract, async, exported. Release tags (`@public`, `@beta`, `@alpha`, `@internal`, `@deprecated`) are separate.

Because the model comes from source, decorators, parameter defaults, `async`, generators and the types of `private` members are all available.

## 8. Applications and framework code

> **Scheduled after alpha (Q-33).** Until then, an application is documented from its program like a library with `visibility: "all"`. Its `tsconfig.json` is used **as it is**: no `noEmit` change and no other change is needed.

- **Framework files.** A program-provider plugin creates the program the way the framework's own type checker does: for Vue, with `@vue/language-core` (as `vue-tsc` does); Svelte and Astro have similar tools. Positions map back to the original file.
- **Decorators** are in the model (§7) with their arguments as source text and, when they can be computed, as values. Surface plugins turn known decorators and calls into surfaces: Angular components and routes, NestJS endpoints, TypeORM entities, Lit elements, Vue and React components.
- **OpenAPI.** A spec plugin ingests OpenAPI 3 documents (from the config, or written by `@nestjs/swagger`); the NestJS surface plugin can also derive endpoints from decorators. The endpoint page has a "Try it" panel that sends the request to a configured server, directly or through the runner (§15).
- Other languages of the ecosystem (CoffeeScript, Flow) need a program-provider plugin.

## 9. The site (default output)

### 9.1 Two output shapes

| Output                         | Shape                                   | Built by                          |
| ------------------------------ | --------------------------------------- | --------------------------------- |
| **Static site** (default)      | Multi-page: one HTML file per page      | `tsdocurator build`                  |
| **Framework project** (§18)    | Single-page app                         | The user's bundler                |
| Either, with a plugin          | SSR, prerendering, other hosting shapes | SSR / prerender plugins           |

**(P-006, revised twice)**

### 9.2 The static site

```text
dist/docs/
  index.html                opens the newest release in the language of the reader
  versions.json  versions.js  versions.html  versions.<locale>.html   the list of the versions (§16)
  latest/<locale>/<page>    a redirect to the page of the newest release, for every page of every version
  <version>/<locale>/
    index.html
    api/<project>/<module…>/index.html       module page
    api/<project>/<module…>/<Symbol>.html    symbol page
    api/<project>/<module…>/~use/<Symbol>.html   "Use" page of a type (P-022)
    tree.html  deprecated.html  index-all.html   hierarchy, deprecated list, A–Z index
    resources/<path>.html
  <version>/data/
    version.json  pages.js  the record of the version and the list of its pages (§16.2)
    nav/<project>.js        sidebar tree (shared by every page, so it is not repeated in each file)
    cards.js                hover-card data: kind, name, module and summary by page path
    search/<locale>.js      search index
    examples/…
    environments/<hash>.json  the packages of the examples, for a site with a playground (§15.2)
  <version>/files/…         the copied files of the resources (images, icons, videos)
  <version>/assets/         each version has its own scripts and styles
    design/tokens.json  css/  icons/  fonts/   the design system (§10)
    js/theme.js  js/base.js  js/versions.js  js/news.js  js/enhanced.js  js/vendor/webkrnl/<package>/…
    js/playground.js  js/playground-frame.js  js/runner-client.js  js/console-format.js   only with a playground
    js/sign-in.js  js/sign-in-handlers.js   only with a sign-in, with data/sign-in.js
```

- Every page is complete HTML, readable without JavaScript. JavaScript adds search, the sidebar tree, the playground, hover cards and the Appearance panel.
- **Two viewing modes (Q-34, decided).** The same output works both ways (§9.5):
  - *From disk* (`file://`, like Javadoc): pages, navigation, search and theming work, with fewer features. A banner says that some features are missing and the experience is not the best. The banner links to a guide page.
  - *Over HTTP* (any static host, `tsdocurator serve`, or another local server): all features.
- **Landing page (built in M10.3).** `<version>/<locale>/index.html` shows the root README, and then the packages. The config can name a Markdown file or an HTML file instead (`landing`). An HTML file goes into the page as it is, because it comes from the owner of the site. Its links and images are resolved as in a document.
- **Sign-in (optional, built in M10.3).** Turned on in the config. It uses `@webkrnl/security` with handlers the user supplies (for example OIDC), and can guard the whole site or some files. A static host cannot keep files secret, so protected pages follow the protected-content contract (§9.4).
- **Header links** (Store, Blog …) and their hover descriptions come from the config. Labels are translation keys.
- **News feed.** A URL that returns JSON (tsdocurator's feed schema), HTML (a fragment) or Markdown (entries with front matter). The page fetches it at run time and falls back to the copy fetched at build time.
- **Responsive** from watch size to 4K, in the four themes of the design deck ([`DESIGN.md`](DESIGN.md)).
- **Checked in a browser.** `pnpm check:site` opens a built site in Chrome at the four sizes in the four themes, runs axe-core (WCAG 2.2 A and AA) and a sideways-scroll check, and writes a review page with the deck slides (M5.5).

### 9.3 Components

Interactive parts are light-DOM custom elements (`tdc-*`) **(P-004)**: sidebar tree, search, symbol page parts, hover card, playground, appearance panel, locale and version pickers, IP-notice banner. Framework projects (§18) reuse them and add a router.

### 9.4 Protected content

**Built in M10.3 (P-021, P-025).** tsdocurator defines a small contract, and the user runs the server. A static host gives every file to every reader, so the protected text must not be in the public output at all.

```text
  the model ----------------------> the whole plan ----> the complete pages and data
      |                                  |                        |
      | publicModel: no protected part   | the same addresses     | only the files that differ
      v                                  v                        v
  the public model ---------------> the public plan      docs-out-protected/  (content server)
                                         |
                                         v
                                    docs-out/  (static host)
```

**The split.** The generator filters the **model**, not the pages. `publicModel` removes the protected projects, modules, symbols, documents, examples and files, and every record of them. The public pages and data files are made from what is left. So a new page or a new data file cannot leak a protected part by mistake. The complete site is made a second time from the whole model. A file that is the same in both goes only to the public folder.

| The public folder has                         | Mark on `<html>`  | A signed-in reader gets                            |
| --------------------------------------------- | ----------------- | -------------------------------------------------- |
| A page with nothing protected                 | none              | The same page                                      |
| A page whose complete version has more, such as the A–Z index | `data-has-more` | The complete page from the content server |
| For a protected page: a page that asks for a sign-in | `data-locked` | The complete page from the content server          |

- Both plans use the same addresses, so a link works before and after the sign-in. This makes the addresses public (R-27).
- The search index, the navigation, the hover cards and the list of the pages exist two times when they differ. The complete ones are data of the content server.
- With `**`, only the guide for reading from disk is public.
- The two folders cannot be one in the other. The build stops with exit code 2.

**The page.** `sign-in.js` loads only on a site with a sign-in. A reader with no session on a public page sends nothing to the identity server.

1. It starts `@webkrnl/security` with the handlers of the owner, with no storage of tokens. `localStorage` has only a mark that a session exists.
2. It calls `restore`. With no session, it shows the button, and `login` starts the session.
3. It asks for `<content>/<path of the page>` with `Authorization: Bearer <token>`. After a 401 it calls `refresh`, and asks one more time.
4. The complete page takes the place of the document, and its scripts start again. The module stays loaded, so the token stays in its memory.

An image or a data file cannot send a token on its own. So the complete page names those files in `data-tdc-src` and `data-tdc-href`, and the script gets them and gives them to the page as `blob:` addresses.

**The contract** is `openapi.json` of `@tsdocurator/protected`. `checkContentServer` asks any server, and tells which rules it keeps. `protectedContent` is the reference middleware for Node.js, Express and Connect. It checks the token before it looks for the file, so a reader without a token gets 401 for every path. To check the token is the job of the owner (`verify`).

`pnpm check:sign-in` builds a fixture with protected parts, starts the site and the content server on two origins, and signs in with Chrome.

### 9.5 Viewing from disk

Browsers restrict pages opened from `file://`: Chrome blocks ES modules, `fetch` of local files and workers, and storage rules differ per browser. So the static site is built in two layers:

| Layer        | Loaded as                                         | Works on `file://` | Gives                                                                  |
| ------------ | ------------------------------------------------- | ------------------ | ---------------------------------------------------------------------- |
| Base         | Classic `<script>` files and data as `.js` files that register with a global (`window.__TDC__`), like Javadoc's search index | Yes | Sidebar tree, search on the main thread, theme before first paint, Appearance panel with best-effort saving, hover cards |
| Enhanced     | ES modules, WebKrnl, workers                      | No (HTTP only)     | Search in a worker, settings through `@webkrnl/state`, translation at run time, caching, the playground, sign-in |

- The base layer checks `location.protocol`. On `file:` it shows the **limited-mode banner** and does not load the enhanced layer.
- The banner is dismissable. It links to a **guide page** (a built-in resource that also works from disk) that shows how to start a local server: `npx tsdocurator serve`, `npx vite <folder>` (Vite's dev server; no Vite project needed), `npx http-server <folder>`, `python -m http.server`, and the VS Code Live Server extension.
- Data files are shipped once, as `.js`. The enhanced layer reads the same files, so the output is not duplicated.

## 10. Design system and theming

**Two levels** **(P-005)**:

1. **Author level.** The site owner keeps the default design system (`@tsdocurator/theme`), extends it, or replaces it in the config. A design system is a folder: `tokens.json` (WebKrnl `TokenSet` shape, `--ds-*` properties), `faces` (fonts), `icons/map.json` and a sprite, `motion.css`, and component CSS that uses only tokens. The owner also fixes the **runtime set**: which accents, surfaces and other options a reader can pick.
2. **Reader level.** The Appearance panel changes the theme within that runtime set. Choices are saved with `@webkrnl/state` and applied before first paint with `renderThemeScript`.

| Reader option  | Source                                   | Note                                                        |
| -------------- | ---------------------------------------- | ----------------------------------------------------------- |
| Text size      | WebKrnl `fontScale`                      |                                                             |
| Color scheme   | WebKrnl `colorScheme`                    | light, dark or system. System also gives the contrast back to the device (Q-41). |
| High contrast  | WebKrnl `contrast`                       | A choice that is the same as the device is saved as `system`, so the page follows the device. |
| Reduced motion | WebKrnl `reducedMotion`                  |                                                             |
| Density        | WebKrnl `density`                        |                                                             |
| Layout width   | tsdocurator extension                       | Separate from density                                       |
| Text style     | tsdocurator extension                       |                                                             |
| Accent         | tsdocurator extension                       | From the runtime set                                        |
| Surfaces       | tsdocurator extension                       | flat, outlined, raised. High contrast has no shadows, so raised is not available there (Q-43). |
| Liquid glass   | tsdocurator extension                       | Independent toggle. It cannot be on with high contrast: turning one on turns the other off. |

The extensions live in a tsdocurator layer over `@webkrnl/branding` (extra preference keys and token modes), so they can be moved into WebKrnl later.

**Tokens and CSS (built in M5.2).** `@tsdocurator/theme` keeps the four deck themes in `tokens.json` (WebKrnl `TokenSet`: `base` is light, then the `dark`, `contrast` and `darkContrast` modes). The build writes one style sheet, `assets/css/site.css`: the token CSS from WebKrnl's `renderThemeCss`, the liquid-glass extension, the icon classes and the component CSS, in the cascade layers `tdc.reset`, `tdc.tokens`, `tdc.base`, `tdc.layout`, `tdc.components` and `tdc.responsive`. A project style sheet with no layer wins over all of them. `assets/js/theme.js` is WebKrnl's `renderThemeScript` plus a tsdocurator part (the `data-file` mark for pages from disk, the glass choice, the closed icon notice). The theme reaches WebKrnl through an adapter (`src/webkrnl.ts`) because of B-001.

**Reader options (built in M5.4).** The Appearance panel saves the WebKrnl options to `platform:theme`, the key of WebKrnl's Design System, and the tsdocurator options (accent, text style, surfaces, layout width, glass) to `tdc:appearance`. Each tsdocurator option is a root attribute (`data-accent`, `data-text-style`, `data-surfaces`, `data-width`, `data-glass`). Over HTTP, the enhanced layer starts WebKrnl's Settings and Design System with the saved choices as defaults, and the panel saves through them. The Design System writes through an adapter root that passes only the theme attributes and the font sizes.

**Liquid glass (Q-44).** The dark mode and a rule for the light theme have the values of the glass: translucent panels, the gradient of the page, and the `glass.*` tokens.

| Token                                 | What it sets                                                               |
| ------------------------------------- | -------------------------------------------------------------------------- |
| `glass.on`                            | 1 with the glass, else 0. The style sheet uses it in `calc()`, for the parts of the layout that change. |
| `glass.blur`, `glass.saturate`        | The blur and the colors of what is behind the glass.                       |
| `glass.contrast`, `glass.brightness`  | The limit of what is behind the glass, so that text stays readable.        |
| `glass.rim`, `glass.sheen`            | The light on the edge, and the light on the surface.                       |
| `glass.scrollbar`                     | `auto` with the glass, so that the scroll bars get the style of the theme. |

Every panel color has a `-solid` token. One rule of `glassCss` sets the solid colors, no gradient and `glass.on: 0`. It applies for `data-glass="off"`, for a browser with no `backdrop-filter`, for forced colors, and for a device that asks for less transparency (R-26). A reader can still turn the glass on after that last one.

The glass of the header is on a `::before`. An element with `backdrop-filter` is the limit of the blur of its children, so a menu in the header would not blur the page. The page goes on under the header only in a browser that can style its scroll bars (`::-webkit-scrollbar`). In Firefox, the page starts below the header.

**Fonts.** Default: Google Fonts through a `<link>` tag (Instrument Serif, Wire One, JetBrains Mono). Custom fonts come from the config (a URL or local files). The theme option `fonts` takes a URL, or `false` for no link.

**Icons.** Default: `@jetbrains/icons`, the only built-in set (there is no fallback set). Users are made aware that these icons belong to their owners and must not be used in licensed designs or claimed as IP: a dismissable banner on the site, a warning from `tsdocurator build`, and notices in the README and the theme docs. Users can change icons in two ways **(P-029)**:

- **In the config:** `theme.icons` replaces the whole set; `theme.iconOverrides` replaces single icons by name.
- **In the generated site, one by one, with no rebuild:** each icon is its own file (`<version>/assets/icons/<name>.svg`), and `<version>/assets/icons/map.json` maps every symbol kind, modifier and UI action to a file and records its `source`. Replacing a file and setting its `source` in the map is enough.

The banner and the build warning show while any entry in the map still has `"source": "@jetbrains/icons"`.

Pages show an icon as `<span class="tdc-icon tdc-i-<name>">`. The CSS paints `assets/icons/<name>.svg` as a mask in the text color, so icons follow the theme. Browsers do not load masks from `file://` (they need CORS), so in limited mode the icons are plain images, inverted in the dark themes. The banner is in the HTML, so readers see it with no script. Over HTTP, the base script reads `map.json` again and removes the banner when no default icon is left, so a swap in the generated site needs no rebuild. From disk the base script cannot read the map, so the banner stays until the next build.

## 11. Search

Built at generate time, one index per locale and version, over **symbols, surfaces and local resources**. It loads on first use and runs in a worker **(P-008)**. Remote resources are a later option.

**Built in M6.**

- **Index:** `<version>/data/search/<locale>.js`, a classic script with compact tables (kinds, folders, pages, places, owners) and one row for each package, module, site page, symbol and member: `[name, owner, kind, page, anchor, place]`. Private members are left out, as on the pages. Resources and their `##` and `###` headings join as the kinds `resource` and `section` (M8.1), and examples as `example` (M8.2). The script has a packed form: folders and owners are tables, and a row leaves out what it shares with the row before it. The engine unpacks it before the first query. Surfaces join when they are built.
- **Engine:** `assets/js/search-core.js`, a small custom engine. A term matches the whole name, its start, the start of a word in it (camelCase, `_`, `.`), its initials (`pq` → `PriorityQueue`), a part of it, the owner of a member, or the module. Every term must match. Main kinds rank first, then shorter names.
- **Where it runs:** from disk, on the page. Over HTTP, the enhanced layer runs it in a worker (`search-worker.js`) that also loads the hover-card data, so the summaries of the results come from the worker and the page parses nothing large while the reader types.
- **Interface:** the search field of the deck header (a search landmark, a labelled field, a status line for screen readers, and the results as links; arrow keys, Escape, `/` and Ctrl+K). On tablets and phones a button opens it. With no script, the form opens the A–Z index.

## 12. Internationalization and localization

- **All text is translatable:** UI, doc comments and resources **(P-019)**.
- The source code and resources of a project are written in **one source language** (`locales.source`, can be overridden per path).
- `tsdocurator i18n extract` writes one catalog per target locale with stable keys, such as `sym:<SymbolId>#summary`, `sym:<SymbolId>#param:<name>` and `res:<path>#<blockHash>`. Each entry keeps a hash of its source text so stale translations are found.
- Catalogs use ICU MessageFormat and load through `@webkrnl/branding`. Other formats (XLIFF, PO) are plugins.
- A resource can also be translated as a whole file (`ARCHITECTURE.fr.md` or `fr/ARCHITECTURE.md`).
- Missing translations fall back to the source text with a "not translated" marker.
- Locale formatting uses `Intl`. Right-to-left locales set `dir="rtl"`, and the CSS uses logical properties.

### 12.1 What M7 built

- **UI text.** Every string of the pages and their scripts is an ICU message with a key, such as `nav.tree` or `search.results`. tsdocurator ships `en`, `fr` and `ar` catalogs (`packages/site/i18n/`). A project catalog can change any message in its `ui` section. The lookup order is the project catalog, the tsdocurator catalog of the locale, of its language, of the source locale, then English. `parseMessage` and `formatMessage` of `@webkrnl/branding` compile and format the messages. The scripts of the page get the compiled messages that they use in `<version>/data/i18n/<locale>.js`, and format them with a small ICU formatter (plural, select, `#`).
- **Content.** `tsdocurator i18n extract` writes `<catalogs>/<locale>.json` with one entry for each part of each comment that the site shows: `{ source, hash, text, stale? }`. The hash is the first 12 hex digits of the SHA-256 of the source text.
  - **Deviation:** content entries are doc-comment text, not ICU. A doc comment has `{@link}` tags, code spans and Markdown, and ICU syntax (`{`, `}`, `'`) would clash with them. The translation is parsed as a comment. Each link gets the place of the source link with the same target, so links keep working.
  - An inherited comment has the keys of the symbol it comes from, so it is translated once. Private members are not in the catalog.
  - Resources (`res:<path>#<hash>`) and whole-file translations came with M8.3 (§13.2).
- **Pages.** Each locale gets `<version>/<locale>/…`, its cards, its search index and its messages. The navigation data is shared: its paths are relative to the locale folder. Each page has `lang`, `dir`, `hreflang` alternates and a language picker. The root page picks the locale from `navigator.languages` (an exact match first, then the language), with a refresh to the source locale when scripts are off.
- **Scripts and directions (R-28).** The CSS puts the Noto font of the script first for Arabic, Hebrew, CJK, Thai, Devanagari and Cyrillic, and the build adds the font to the Google Fonts link. Arabic and the other connected scripts get no letter spacing. Code, signatures and symbol names stay left to right; arrows turn on right-to-left pages.

## 13. Resources

- **Where from:** the configured folders and every folder under them, the root README and package READMEs, and the local files they link to (images, icons, videos), which are copied to the output.
- **Formats:** Markdown is built in. MDX, HTML, notebooks and others come through resource-format plugins.
- **Special layouts:** front matter `type` picks a layout: `architecture`, `plan`, `roadmap` (timeline), `milestones` (status table), `conventions`, `tutorial` (steps), `changelog`, `guide`. A resource has no symbol relations, so it gets a simpler page than a symbol.
- **Versioned** with the site (§16). Resources can link to symbols with `{@link}`.

### 13.1 What M8.1 built

- **`@tsdocurator/resources`.** `discoverResources` finds the READMEs and the Markdown files of the resource folders (config `resources`, default `docs/`), then follows their local links. `renderMarkdown` renders them with markdown-it (A-43). The model gets `resources` (the source text, the front matter, the title and the layout) and `assets` (the files to copy). Every path is relative to the workspace root (R-06).
- **Links.** A link to another resource goes to its page, with its anchor: heading ids are the ids of GitHub, so links that work on GitHub work on the site. An image or another file goes to its copy in `<version>/files/<path>`, one copy for every locale. A link to a source file goes to the page of its module. A `{@link}` tag resolves against the model with the rules of the linker (`resolveReference` of `@tsdocurator/core/linker`), and also by the name that an entry point exports. A link that the site cannot have is text, as an unresolved reference of a doc comment is, and a diagnostic: a missing file, a file out of the workspace, and a file that can hold secrets, which is never copied.
- **Pages.** `resources/<path>.html` for each resource, and `resources.html`, the list of all, by folder. The header has a **Docs** link. On a resource page, the sidebar lists the resources by folder, and the rail lists the `##` and `###` headings.
- **Layouts.** `type` in the front matter, else the file name (`CHANGELOG.md`, `MILESTONES.md`, `ARCHITECTURE.md` and others), else `document`. Architecture, conventions and guide number their sections when the headings have no numbers. Plan, roadmap and milestones show a table of the status of each section: the words after "Status" and a colon, with the state they mean (done, active, planned, blocked). A roadmap adds a timeline, a tutorial numbered steps and their list, and a changelog the list of its versions.
- **Search.** Each resource is found by its title, and each `##` and `###` heading by its text.
- **Doc comments** use the same renderer since M8.2 (`renderCommentMarkdown`): lists, tables, quotes, emphasis, links and headings. The comment tree has the tags, the code spans and the code blocks already apart, so the site writes the nodes as Markdown again, with a placeholder for each inline tag. Headings go three levels down. Formatting elements of HTML stay when each one is closed, and other tags are text, so `Promise<T>` keeps its `<T>`. The HTML of a translation is always text (R-21).
- **Not yet:** resource-format plugins (MDX, HTML, notebooks) come with the plugin hooks after alpha.

**Code blocks (M8.4, P-035).** `highlightCode` of `@tsdocurator/resources` writes every code block of the site: in doc comments, documents, examples and release notes. The base script gives each code block and each signature a button that copies the text. The build does not write the button, because it does nothing with no script. In the editor of the playground, the button copies the text of the reader.

```text
  code + language --> Shiki --> the role of each part --> <span class="tdc-string"> --> --ds-code-string
```

Shiki has a theme with a role in place of each color, so the HTML has only classes. The signatures use the same classes. With forced colors, a code block keeps its background and its colors (`forced-color-adjust: none`), because one color for all parts would remove what the colors show.

### 13.2 What M8.3 built: translated resources

- **Whole file.** `NAME.<locale>.md`, or `<locale>/NAME.md` beside `NAME.md`, is the translation of `NAME.md`, also for a README. It is not a resource of its own. Its links and images are read as those of the source. It wins over the catalog, so `i18n extract` lists no parts of that resource for that locale.
- **Is it up to date?** `sourceHash` in the front matter of the translation is the hash of the title and the body of the source. `i18n extract` prints the value. When the source changes, `lint` warns, and the page shows the translation with a notice and a link to the source. This differs from a catalog entry, where a stale part shows the source: one changed word must not hide a whole document.
- **Parts.** For the other resources, the catalog has one entry for each text part: a heading, a paragraph, an item of a list or a cell of a table. The key is `res:<path>#<hash of the text>`. The structure of the page always comes from the source, so a translation cannot break it. Code blocks, blocks of HTML, and texts with only code, a package name or a version are not parts.
- **A changed part** has a new hash, so it has a new key. `i18n extract` compares it with the old parts of the same file, and moves the translation of the most similar one to the new key with `"stale": true`. An obsolete entry with no translation is removed.
- **Fallback.** A document with no translation has one "not translated" note. In a document with some translations, each part that has none has its language, its direction and the note.
- **Section ids** are the ids of the source in every locale, so a link to `GUIDE.md#install` works in each of them, and the language picker keeps the section when scripts are on. A whole-file translation gets them when it has the same headings, and it keeps its own ids too. When the headings differ, `lint` warns.
- **Links between languages.** A link to `GUIDE.fr.md` goes to the French page. A link from `GUIDE.fr.md` to `GUIDE.md` goes to the page in the source language.
- **Status tables** find the status in the source text, and show the word for it in the language of the page.
- **HTML.** The HTML of a catalog entry is text, except formatting elements with no attributes, such as `<kbd>`, when each one is closed (R-21). A whole-file translation is a file of the repository, so its HTML stays (A-09).

## 14. Examples

**(P-010, P-032)**

- **Sources:** `@example` block tags in doc comments, and example files: `*.example.md` beside the code and `EXAMPLES.md` per folder in the WebKrnl format.
- **Source, not compiled.** Examples are snippets of source code placed in the page. tsdocurator does **not** compile, run or check them.
- **Runnable from the start.** Authors write every example so that it runs as it is, with the declared `runtime` and environment. This is an authoring rule; tsdocurator does not enforce it. An optional `text output` block shows the expected output.
- **Editable** in the playground when a server is configured (§15.2).

### 14.1 What M8.2 built

- **Files.** `discoverExamples` of `@tsdocurator/resources` finds `EXAMPLES.md` and `*.example.md` in the folder of each project. It skips `node_modules`, `dist`, `coverage`, folders that start with a dot, and the resource folders, whose files are documents. The config option `examples` leaves files out, or turns the examples off. The model has `examples`: one entry for each file, with its title, its intro and its examples (id, title, runtime, description, source files, output, notes).
- **Format.** The WebKrnl format, read with tolerance. An example with no marker gets an id from its file and its title. An example with no `file=` and only one block of code uses that block as its entry point. A `*.example.md` with no marked `##` heading is one example. Each deviation is a warning: `example-marker`, `example-id`, `example-runtime`, `example-code`.
- **Place.** `NAME.example.md` is on the page of the module `NAME` beside it. `EXAMPLES.md` is on the page of the `index` module of its folder. So `packages/state/src/device/EXAMPLES.md` is on the page of the barrel `src/device`, and `packages/core/src/testing/EXAMPLES.md` on the page of `@webkrnl/core/testing`. When no entry point reaches that module, it has no page. Then the examples go to the nearest module above it that has one, and last to the page of the project.
- **Page.** The section **Examples** of a module page shows each file, and each example as an accordion with its runtime, its text, its source files and its output. The accordions start open on a page with four examples or fewer. A link to an example opens it. The HTML has no Run button (P-032). The playground adds one when the config has a server (§15.2).
- **Links.** The links of an example file follow the rules of resources (§13.1). A link to an example file goes to the page that shows it.
- **Search.** Each example is found by its title.
- **Locales.** The titles and the texts of the examples are parts in the catalog, with the keys of resources (§13.2). The code and the output are never translated. There is no whole-file translation of an example file, because a copy of the code would become old.

## 15. Playground and the runner protocol

**(P-009, P-017)**

- **No server, no run.** Without a configured server, examples are shown as source (with their expected output block, if any) and have no Run button.
- **With a server**, the user-supplied server **compiles and runs** the example source over the **tsdocurator Runner Protocol**. tsdocurator never compiles examples.
  - Server runtimes (node, deno, bun, or any other) run on the server and stream the output back.
  - The `web` runtime: the server compiles the example for the browser and returns the module; the page runs it in a sandboxed, opaque-origin `<iframe>`.
- **Environments.** At build time, the config gives one `package.json` per environment, with its dependencies. The build ships the manifest and its hash. The server installs each environment once and caches it by hash, and is responsible for making the documented workspace packages available (from the registry or from source).

The protocol is language-neutral, so a runner can be written in Go, Python, Rust or anything else:

- **Envelope: JSON-RPC 2.0**, with the conventions of the Language Server Protocol and the Model Context Protocol, which are both built on it: an `initialize` handshake that exchanges capabilities, `$/cancelRequest` for cancellation, and notifications for streamed output **(P-017, Q-27)**. There are no batches, and a receiver ignores unknown fields.

  | Method                 | Kind                          | Purpose                                                        |
  | ---------------------- | ----------------------------- | -------------------------------------------------------------- |
  | `initialize`           | request (client → server)     | Protocol version, client info, token → runtimes, limits, ready environments |
  | `environment/prepare`  | request                       | Install an environment: the text of its manifest and the hash of the text |
  | `run/start`            | request                       | Runtime id, source files, entry, environment hash, time → `runId`, and `module.code` for a `web` runtime |
  | `run/stdin`            | notification (client → server)| Input for a running program, or the end of the input           |
  | `run/stop`             | notification (client → server)| Stop a run                                                     |
  | `run/output`           | notification (server → client)| `runId`, stream (`stdout` / `stderr`), sequence number, data   |
  | `run/exit`             | notification (server → client)| `runId`, reason (`exit`, `stopped`, `timeout`, `output-limit`, `failed`), exit code, duration |
  | `$/cancelRequest`      | notification                  | Cancel a request that has no response yet                      |
  | `ping`                 | request, both directions      | The heartbeat                                                  |

- **Transports:** WebSocket by default, one JSON-RPC message per frame. HTTP as the fallback, on the same host and path: a `GET` opens a stream of server-sent events, whose first event gives the address for the `POST` of each client message. WebTransport as a later plugin. Webhooks only for batch runs. WebRTC is not used (it needs a signaling server anyway).
- **Versions:** the user who runs the server decides which runtimes and versions it offers. It reports them in the `initialize` result.
- **Shipped like WebKrnl's wire protocol:** a JSON Schema for the messages, valid and invalid fixtures, and a conformance runner in `@tsdocurator/runner-protocol`.
- **Security is the server's job:** isolation (containers or micro-VMs), CPU, memory and time limits, no network by default, and rate limits. The client never sends secrets.

### 15.1 What M9.1 built: the protocol and a reference server

- **`@tsdocurator/runner-protocol`.** The types of the messages, the schema that `scripts/build-schemas.ts` makes from them, the fixtures, and `runConformance`: 29 rules on both transports. The tests put a proxy with 18 faults before the reference server, and each fault must break its rule.
- **`@tsdocurator/runner`**, with the executable `tsdocurator-runner`. It has the runtimes `node` and `web`.
  - **Compile.** Rolldown bundles the files of the example in memory. A file can import the other files, packages, and the modules of Node.js for `node`. An error has the file, the line and the column.
  - **Packages.** With `--workspace`, the import paths of the workspace go to their source through `resolveEntryPoints`, so no build is needed. With `--environment`, the server installs a manifest one time with `npm install --ignore-scripts`. It accepts only the manifests that its operator gave.
  - **Isolation.** A run is a Node.js process with `--permission`. It cannot read other files, write, start a program or see the variables of the server. Its output does not show the paths of the server. **The network is open.** The server is documented as not hardened (A-31).
  - **Origins.** The server checks the `Host` and the `Origin` headers of both transports (R-61).
- **Not in the reference server:** type checks, Vue, Svelte and Angular files, and a package whose `exports` do not lead back to `src` and that has no build.

### 15.2 What M9.2 built: the playground of the page

```text
config: playground.server         build                         page
  wss://run.example.com    -->    data-runner, data-play   -->  playground.js: Run, Edit, Stop, Reset
  environments             -->    manifest file and hash        runner-client.js  <-- WebKrnl Realtime -->  server
  (no server)              -->    no mark, no script            playground-frame.js: a `web` module in a sandbox
```

- **The build** (`packages/site/src/playground/playground.ts`) marks the examples that can run. `any` gets every runtime of the config, `browser` gets only `web`, and `none` gets no mark. A site with no server has no mark, no script of the playground and no WebKrnl transport. So its examples are source only.
- **The client** (`runner-client.js`) uses Realtime of `@webkrnl/transport`, which has a pluggable protocol. The encoder writes `publish` as a JSON-RPC message and the heartbeat as a `ping` request. The first try is a WebSocket and the second is HTTP. The page connects when the reader selects Run, not before, and it leaves after two minutes with no run. A lost connection ends the runs, because a session of the server ends with it. The next run connects again.
- **The editor** is a text field for each source file. Tab moves the focus, as on the rest of the page, and Ctrl+Enter runs. The input of a program (`run/stdin`) has no field yet.
- **The sandbox** (R-22). A `web` module runs in an `<iframe sandbox="allow-scripts">`. With no sandbox page (§15.3), the frame never has `allow-same-origin`. Its console goes to the page as messages, with values written as Node.js writes them. The page accepts a message only from the window of the frame. An endless loop does not stop the page, and Stop removes the frame.
- **What this sandbox does not have:** `localStorage`, `sessionStorage`, IndexedDB, cookies, the cache, the file system, Web Locks and `history.pushState`. The frame tells the page when a program uses one of them, and the status shows the reason. Section 15.3 is about these examples.
- **A server on the computer of the reader.** Chrome asks the reader for permission when a public page connects to it. The page says so, and waits two minutes and not 15 seconds. When the reader refused, the status says how to allow it.
- **Pages from disk** have no playground: the enhanced layer needs HTTP (section 9.5).
- **The watch layout** has no code (the deck), so it has no playground.
- `pnpm check:playground` checks a built site with the reference server in Chrome: a reader, the sandbox, the HTTP transport, every example on `web`, and axe at four sizes in four themes.

### 15.3 What M9.3 built: the sandbox page

A `web` example that needs storage or its own address runs on a page of another origin (P-034).

```text
https://docs.example.com                 https://docs-sandbox.example.net
  playground.js                            sandbox page (one HTML file)
    is the origin another one? no --> nothing runs
    <iframe src> ----------------------->  is this my origin, and is the parent on another one?
                 <-- ready -------------
                 --- start, code ------->  empty the storage, set the address to /, run
                 <-- output, end -------
                 <-- blocked, reason ---   the origin is wrong, or another tab holds the storage
```

- **One page, three ways to give it.** `sandboxPage(address)` of `@tsdocurator/runner-protocol` makes the HTML, with its scripts in it. The reference server gives it. `tsdocurator build` writes it. A server of your own can call the function.
- **The build** writes the page to `<out>-sandbox`, beside the site and never in it. On the origin of the docs, a program could read the storage of the docs. For an address on this computer, the build writes nothing, because the reference server gives the page.
- **Two checks of the origin.** The page of the docs compares the address with its own origin before it asks the server for the module. The sandbox page has its own origin in its HTML, and it runs a program only there, and only for a parent on another origin. So a copy on the wrong host runs nothing, also when another site shows it in a frame.
- **The storage** is empty at the start of each run: `localStorage`, `sessionStorage`, IndexedDB, the cache, the files, the cookies and the service workers. The programs of one page share the storage, so a new run removes the frame of the run before it. When another tab holds a database open, the page says so.
- **An endless loop.** Stop removes the frame. Chrome then puts the next frame of the same origin in the process where the loop still runs, and that frame never answers. So the page of the docs tries again with a new frame after two seconds, which works. Chrome ends the process with the loop some seconds later.
- **The reference server** gives the page on its own port, with the host name `sandbox.localhost`. The name makes another origin, and such a name shares no cookies with `localhost` or `127.0.0.1`. The server refuses its own sandbox origin on both transports, so a program in the page cannot start a program on the server. `Content-Security-Policy: frame-ancestors` lets only the sites of the server show the page.
- **Another site is better than another origin.** A subdomain of the docs gets the cookies of the parent domain. It can also share a process with the docs, and then an endless loop stops the page of the docs. The reference server sends `Origin-Agent-Cluster: ?1`, which asks the browser for a process of its own.
- With no `playground.sandbox`, everything is as in section 15.2.

## 16. Versioned docs

Each build writes one version to `<base>/<version>/` and keeps the others (A-27). The version comes from `--version-name`, the config, or the version that the published packages share **(P-020, P-033)**. The version of a private root does not count. A separate command builds the docs of past releases ([16.4](#164-what-m102-built-past-releases)).

### 16.1 What M10.1 built: the versions of a site

**Three kinds of version:**

| Kind         | Example                  | Folder                                                                   |
| ------------ | ------------------------ | ------------------------------------------------------------------------ |
| `release`    | `1.4.0`                  | One for each version.                                                    |
| `prerelease` | `2.0.0-rc.1`             | One for each version.                                                    |
| `channel`    | `--channel canary`, or a version that is not a number, such as `main` | One for the channel. Each build replaces it. |

**`latest`** is the release with the highest version in the order of Semantic Versioning, not the last build. So a fix for an old line, such as `1.4.7` after `2.0.0`, does not become `latest`. A site with no release uses its newest prerelease, and then its newest channel.

**What the reader gets:**

- **The picker** in the header lists the newest 12 releases, the prereleases and the channels in groups, with their dates. It keeps the page, the section and the language. It is a button with a native popover. With no script, it is a link to `versions.<locale>.html`, a page with every version.
- **The nearest page.** When the other version does not have the page, `nearestPage` looks for the same name in another module, and then for the module above. Two modules that are equally near give no guess. A note on the new page names the page that the reader wanted.
- **A banner** on a page of an old release, a prerelease or a channel, with a link to the same page of the newest release. A closed banner stays closed until there is a newer release.
- **Redirects.** `latest/<locale>/<page>` goes to the newest release for every page that any version has or had. So `latest/` is an address for links from other sites. A channel or a version that is built again has redirects for the pages that it had before.
- **The `@since` filter** on the A–Z index shows the names that came with a version or later. A member with no tag has the version of its class.

**Canonical addresses (R-31).** `versions.js` sets `<link rel="canonical">` to the same page of the newest release. It is not in the HTML, because an old page does not change and cannot know the newest release. A search engine that runs no script does not see it.

### 16.2 The files of the versions

- **A version folder is complete.** It has its own scripts, styles, icons and data, so a build never changes how an old version looks. The only thing outside that a page needs is the list.
- **Each folder describes itself** in `data/version.json`: the version, its kind, date, locales, pages and moved pages. A build reads these files and makes the root list again from the folders that are there. So the list is right again after the next build when two builds wrote it at the same time, or when somebody deleted a folder.
- **`versions.json` is the last file** of a build. `versions.js` has the same list for pages from disk.
- **`data/pages.js`** has the pages of one version. The picker loads it only when the reader points at a version.
- **`?v=<hash>`.** The addresses of scripts, styles and data have a hash of the build, so a page never uses the files of another build from a cache (R-18). The hash covers all of these files together.
- **A build writes only the files that changed,** and removes the files that the new build does not have. The redirects of `latest/` rarely change, so most builds do not write them.
- **The date** is the date of the commit, not of the build, so two builds of one commit are equal. `SOURCE_DATE_EPOCH` wins over it.

The site of WebKrnl has about 2500 files and 110 MB for each version, and about 2300 small redirects (1.4 MB) in `latest/`.

### 16.3 The contract between versions

Nobody builds an old version again, so its scripts read a list that a newer tsdocurator wrote. Three rules keep that possible:

1. The fields of format 1 of `versions.json`, `data/version.json` and `data/pages.js` never change their names or their meaning. New fields can come.
2. A change that breaks rule 1 needs a new file name. The old file stays beside it.
3. A page address stays `<version>/<locale>/<page>`.

`pnpm check:versions` builds a fixture two times with changed code, proves that the first version did not change, and uses the picker in Chrome over HTTP and from `file://`.

### 16.4 What M10.2 built: past releases

`tsdocurator releases` lists the releases that a project already had, and `tsdocurator releases build` builds their docs one time each **(P-033)**.

```text
 config (list)   git tags   npm registry   GitHub releases
        \            |           |              /
         +-----------+-----------+-------------+
                     |  findReleases: one entry for each version
                     v
              releaseStatuses:  built | chosen | left-out | no-commit
                     |                    |
        releases.json (the facts)    for each chosen one, the newest first:
                     |               git worktree -> install -> tsdocurator build (a new process)
                     v                    |
              releases.html          <version>/
```

**The sources.** Each source adds what it knows to the entry of a version. The commit comes from the config, then a tag, then `gitHead` on npm. The date comes from the config, then npm, then the tag. A source that does not answer gives a warning, and the other sources still count.

**The choice.** The default is the newest release of each minor version, with no prereleases. When the newest release of a group has no commit, the next one is taken. A group that has docs of the newest release, or of a later one, needs nothing. So a second run builds nothing. A version on the command line wins over every option.

**The build of a release** is careful, because an old release has old dependencies (R-60):

| Danger                                           | Answer                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| An install script of an old dependency           | Every package manager runs with its option for no scripts, and only from the lockfile.      |
| A git hook of the repository                     | The worktree is made with an empty folder of hooks.                                        |
| A secret in the environment                      | A list of plain variables passes, and nothing else. Only the install can get more, by name (`releases.env`). |
| A change of the working tree                     | The worktree is in a temporary folder. It goes away at the end, also after Ctrl+C.         |
| An install or a build that does not end          | Each has 15 minutes. Then the program and the programs that it started are stopped.       |

The build uses the config of today, not the config of the commit, so all versions look the same and one config is enough. The date of the release is the date of the version, through `SOURCE_DATE_EPOCH`. The releases build one after the other, because each build writes the list of the versions.

**The facts stay in the site.** `releases.json` has the dates, the npm tags, the deprecations and the notes. `tsdocurator build` reads this file and makes `releases.html` again, so a normal build needs no network. When npm or GitHub does not answer, the facts from before stay. The page leaves out the canaries of GitHub, because a project can delete them.

**The notes are text from outside.** Their HTML shows as text, only `http` and `https` links work, and images become their alternative text. So the page sends no request (R-21).

## 17. WebKrnl plumbing

[WebKrnl](https://github.com/tonyoruovo/WebKrnl) is used wherever it fits:

| WebKrnl                  | Use                                                                              | Where              |
| ------------------------ | -------------------------------------------------------------------------------- | ------------------ |
| `@webkrnl/core`          | The kernel that boots the groups below in the site (`Kernel`, `defineGroup`)     | Run time           |
| `@webkrnl/branding`      | Design System: token model, `renderThemeCss`, `renderThemeScript`, `resolveTheme`, `contrastRatio`. Translation: ICU catalogs (UI and content), locale negotiation | Build and run time |
| `@webkrnl/state`         | Settings: reader appearance, locale and version choices, banner dismissal. Storage: playground drafts, cached search indexes and model slices | Run time |
| `@webkrnl/transport`     | Network: news feed and data requests with retry and caching. Realtime: the transport of the runner protocol | Run time (Realtime: lazy) |
| `@webkrnl/security`      | Consent, which Settings needs. Auth: optional sign-in                            | Run time (Auth: lazy) |
| `EXAMPLES-FORMAT.md`     | Example file format                                                              | Build time         |

WebKrnl groups its features into these packages since the canary of December 2026. Before that, each feature had a package of its own, such as `@webkrnl/design-system`. The id of a unit has its group: `state/settings`, `branding/design-system`.

**How tsdocurator gets WebKrnl (A-36):** always from the **canary build** (owner decision, 2026-12-26). WebKrnl publishes each canary as a GitHub release with one tarball for each package and a `manifest.json`.

- The catalog `webkrnl` of `pnpm-workspace.yaml` names the tarballs of one **dated** release (`canary-<date>-<time>`), not the moving tag `canary`. So the lockfile stays valid, and all packages have the same version, which their peer dependencies need.
- The CI job `webkrnl` checks out the commit of the same canary.
- `pnpm webkrnl:canary` reads the manifest of the newest canary and writes the tag and the commit. `pnpm webkrnl:canary --check` only tells if a newer one is out.
- WebKrnl keeps its newest 20 dated canaries. After that, the pinned tarballs are gone, so the pin must move often (R-14).

The published packages (npm, JSR and GitHub Packages, Q-26) are for users who take WebKrnl on their own. tsdocurator does not use them now.

The static site gets WebKrnl as files copied from `node_modules` into `assets/js/vendor/webkrnl/` at build time, not from a CDN, so the site works offline. The build copies only the modules that the site imports, and what they import (58 files, about 374 KB). The import map of the page names the entry modules (`VENDORED_MODULES` of `packages/site/src/vendor/vendor.ts`). A site with a playground has 11 more files, for Realtime. They load at the first run.

tsdocurator is the official documentation tool of the WebKrnl project and will run in its CI (owner decision, 2026-12-26).

tsdocurator may extend WebKrnl (for example the appearance options in §10).

## 18. Framework projects

**(P-011, revised)**

- `tsdocurator create-app --framework <vue|react|svelte|astro|angular|vanilla>` writes a **separate project** with its own `package.json` and dependencies (default folder `docs-app/`). Its build produces a **single-page app**. SSR and prerender plugins can add server or static rendering.
- **Ownership.** After creation the project belongs to the user. Later runs of tsdocurator write only to the *generated zone* (`src/tsdocurator/generated/` and `public/tsdocurator-data/`): data, route tables, types. Every generated file has a header that says so. `tsdocurator upgrade-app` brings template updates as a three-way merge against a stored base copy, `.tsdocurator/app.json` (§18.2).
- **Same features:** the pages are thin framework shells around the same HTML, scripts and data as the static site, so search, theming, i18n and the playground work the same in every framework.
- **Built:** vanilla, Vue, React and Svelte on Vite, Astro, and Angular with the builder of its CLI. webpack variants come as plugins.

### 18.1 How it works (built in M11.1)

`generateSite` gives the parts of a page to a page writer. There are two:

```text
                           +--> HTML_WRITER   --> 1.0.0/en/tree.html        the static site
  pages.ts --> IPageParts -+
                           +--> RECORD_WRITER --> 1.0.0/en/tree.html.json   a framework project
```

So a page of an app cannot differ from the page of the static site. A record has the HTML of each part (`header`, `bar`, `sidebar`, `main`, `rail`, `social`), and the styles, the scripts and the attributes that the page needs.

```text
  index.html --> boot.js      the versions, the import map, the base script, the first record
             --> src/main     the framework starts, with the client of the generated zone
                   click --> client.js --> record --> the framework shows the parts --> mount()
```

- **One package.** `@tsdocurator/app` has all the templates, in place of a package for each one. A template is about 60 lines, and all of them use one client (`assets/client.js`).
- **Generated zone.** `manifest.json` has the hash of each file in `src/tsdocurator/generated/`. A build that finds another hash stops before it writes, unless `--force` is there. The folder `public/tsdocurator-data/` has the rules of the output folder of a static site: the marker `.tsdocurator-output`, and the other versions stay.
- **Routing.** The addresses are the addresses of the static site. `data-routing="query"` puts the path after `?`, for a server that cannot send `index.html` for every address. This replaces the hash mode of the plan: the docs use `#` for sections and for the drawers of small screens, so a path after `#` would break both.
- **Another version or language** loads the document again. Each build has its own scripts and styles, and an old version keeps the ones that it was built with (R-18).
- **The scripts of the site** can start and stop for each page (`__TDC__.mount`, `unmount`). WebKrnl and the search worker stay for the same document.
- **Accessibility.** After a navigation, the title of the document changes, a status region announces it, and the focus goes to the main part.
- **Not documented.** Workspace discovery and the resources leave out each folder with `.tsdocurator/app.json`. Else the docs would come back into the docs.

### 18.2 Updates, sign-in and past releases (built in M11.2)

**Updates.** `.tsdocurator/app.json` has the first copy of each file of the template, and the values that filled it. `upgradeApp` compares three texts for each file:

```text
  base    the copy in app.json          base = yours                --> updated
  yours   the file in the project       base = theirs               --> kept, no line in the report
  theirs  the template of today         all three are different     --> merged, or conflict
```

- A text file is merged by lines. A conflict gets the marks of git (`<<<<<<< yours`), so an editor can show it.
- A JSON file is merged by keys, because a mark would break it. A conflict keeps your value, and the report names both.
- The command computes every file before it writes the first one, and it writes `app.json` last. The exit code is 1 for a conflict.
- A build says when the template is newer. It never changes your files.

**Sign-in.** The split of §9.4 is the same for both page writers, so the public records have no protected part. The complete records go to `<app>-protected`, beside the project, because the whole project can go to a server.

```text
  the reader opens a page --> the public record (locked, or has more)
                          --> sign-in.js restores the session
                          --> the complete record, with the token --> the same document shows it
```

- After a sign-in, the document stays. The page, the search and the navigation change to the complete ones.
- A session that ends while the document is open shows the sign-in button again.
- One folder cannot have protected HTML pages and protected records. A build that would mix them stops with exit code 2.

**Past releases.** `tsdocurator releases build --app <folder>` builds each release into the project. It looks at the generated zone before the first install, so a changed file does not cost the time of a build. `routes.js` has the versions in the order of the version menu.

### 18.3 Svelte, Astro and Angular (built in M11.3)

A template is one, two or three layers of files. The last layer that has a file wins, and `_hosting.md` of a layer is the part of the README about servers:

```text
  shared/ --> vite/ --> vanilla/, vue/, react/, svelte/
          +-----------> astro/
          +-----------> angular/
```

- **Svelte** makes a signal from `docs.subscribe` with `createSubscriber`. `{#key}` gives each page new elements.
- **Astro** has no framework in the browser. `getStaticPaths` reads the records of the generated zone, so each address has a document with the title and the language of its page, and `404.html` is for the others. A `<template>` in the layout has the parts of a page, and a short script fills them from the client.
- **Angular** shows the HTML with a pipe that trusts it, because Angular removes ids and forms from other HTML. The HTML comes from the build, which escapes the text of comments (R-21). The document has no `base` element: with one, a link such as `#main` would leave the page. So a folder of a domain needs `deployUrl` and the address of `boot.js`, not `baseHref`.
- **TypeScript.** The type checks of these three, and of Vue, need TypeScript 6. React and vanilla have TypeScript 7.

## 19. Configuration

Formats **(P-018)**: `tsdocurator.config.json`, `tsdocurator.config.yaml` / `.yml`, and `tsdocurator.config.{ts,mjs,js}` with a typed `defineConfig`. XML is not built in: VS Code supports it only through an extension with a separate XSD, which would be a second schema to keep in step.

**Editor support:**

- The JSON Schema ships in the CLI package (`@tsdocurator/cli/schema/config.schema.json`) and is generated from the TypeScript config types, so the two cannot drift.
- JSON: `"$schema": "./node_modules/@tsdocurator/cli/schema/config.schema.json"` (offline and version-matched). After the first release, a [SchemaStore](https://www.schemastore.org) entry for `tsdocurator.config.{json,yaml,yml}` gives completion with no `$schema` line.
- YAML: the Red Hat YAML extension reads `# yaml-language-server: $schema=<path>` and SchemaStore.
- TS/JS: `defineConfig` gives types and hover docs.

**Built in M5.5.** The loader is `loadConfig` of `@tsdocurator/cli`. The schema `packages/cli/schema/config.schema.json` is generated from `ITsdocuratorConfig` by `scripts/build-schemas.ts`, and `pnpm check` checks that it is up to date. Every config is checked against it. The options of the user guide are in [`CONFIG.md`](CONFIG.md). The draft schema of the planning phase is replaced: its sections for later milestones (search, locales, versions, resources, examples, the playground, sign-in) come back with those milestones.

## 20. TypeScript version and runtime

- tsdocurator uses the **project's own TypeScript compiler API** to create the program (§5). It reads the project's `tsconfig.json` or `jsconfig.json`; JavaScript projects need `allowJs` (and `checkJs` for full JSDoc types).
- **TypeScript 7.** The native compiler (`tsgo`) does not yet offer the JavaScript compiler API this design needs. A project that uses only TypeScript 7 also installs a TypeScript with that API (for example `@typescript/typescript6`, as WebKrnl does) and names it in the config (`typescript`). A TypeScript 7 back end is added when its API is stable, behind the same internal interface **(P-031)**. There is no fallback binder.
- **Memory.** One program is in memory per worker at a time; it is released after its project is extracted. Projects run in parallel in worker processes, limited by a configurable number.
- The CLI runs on **the runtime the user invokes**: Node, Bun or Deno. The code uses only `node:` APIs that all three implement, and CI tests all three.
- **Versions are the user's responsibility (Q-31, decided).** tsdocurator declares no minimum TypeScript or runtime version as policy. It documents the range it is tested on, checks for the APIs it needs at start, and stops with a clear message when one is missing.
- **Tested TypeScript range (M2, 2026-10-11):** 5.8.3 (the oldest) and 6.0 (the newest with the JavaScript API). TypeScript 7.0.2 is detected and reported as `no-compiler-api`. TypeScript upgrades that change the docs are expected: the project and its docs are rebuilt together.

## 21. Repository layout (planned)

```text
docs/                   these documents; CONFIG.md is the guide to the config file
packages/core/ program/ workspace/ resources/ i18n/ runner-protocol/ runner/ protected/ site/ theme/ app/ cli/
packages/plugin-*/      built-in plugins
packages/app/templates/ framework project templates
fixtures/               small monorepos for tests: pnpm, npm, yarn (node_modules and PnP), bun;
                        libraries with barrels; apps in Vue, Angular, NestJS; CoffeeScript; OpenAPI
```
