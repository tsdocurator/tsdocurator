# Architecture

> **Status: revision 5 (2026-10-11).** In revision 5, tsdocurator is **program-first**, as TypeDoc is. It builds one TypeScript program for each project through the compiler API, and reads the model from the checker of that program. Revision 4 read declaration files, and revision 5 replaces that design. The numbers of decisions (`Q-nn`, `R5-n`), assumptions (`A-nn`), risks (`R-nn`) and proposals (`P-nnn`) are numbers of entries in the internal documents of the project. Names follow [`CONVENTIONS.md`](CONVENTIONS.md).

## 1. Goals

1. **Libraries first.** tsdocurator is a set of libraries, and the command is a small program over them. Javadoc has the same form: the `javadoc` command uses the `jdk.javadoc` module and its `jdk.javadoc.doclet` package. A developer can use the libraries alone to read the docs and the types of a project. Examples are a linter, an IDE plugin, a code generator and another renderer.
2. **Javadoc is the model.** tsdocurator follows the design of Javadoc: its element and doc-tree APIs, doclets, taglets, doclint and reference syntax. It does not follow the design of TSDoc or API Extractor. It still reads JSDoc and TSDoc tags, because existing code uses them. **(P-030)**
3. **Program-first.** tsdocurator makes one TypeScript program for each project, through the compiler API of the project. The checker of that program answers each question about symbols, types and links. So there is one pass of the compiler. **(P-031)**
4. **Clean projects only.** tsdocurator does not document a project with compile errors. It shows the errors.
5. **Monorepos are the normal case**, including the split between libraries (`packages/`, `modules/`) and applications (`apps/`, `app/`).
6. **The default output is a static multi-page site** (like Javadoc). Each page is one HTML file, so it loads fast from a local or static host.
7. **Framework projects as an option.** tsdocurator can also write a separate project for Vue, React, Svelte, Astro or Angular. The user changes its code, and builds it into a **single-page app**.
8. **Easy to restyle.** Fonts, colors, icons and animations come from one replaceable design system.
9. **A complete docs site.** The site has examples that run on a server of the user, translations of all text, themes, search and resources. It has navigation by package, entry point and barrel, the docs of each version, and an optional landing page and sign-in.

### Non-goals (for now)

- Documentation of languages other than JavaScript and TypeScript. (A server of the runner protocol can be in any language.)
- A hosted service.
- A language server or a daemon that runs all the time. The project looked at this option and rejected it.
- A compiler or a runtime for the examples. The pages show the code of an example. A server of the user compiles and runs it (§14, §15).

## 2. Javadoc as the model

### 2.1 Mapping

| Javadoc (JDK)                                 | tsdocurator                                     |
| --------------------------------------------- | -------------------------------------------- |
| module `jdk.javadoc`                          | the `@tsdocurator/*` libraries                  |
| `javax.lang.model.element` (`Element`, `TypeElement`) | `@tsdocurator/core/model` (`ITypeData`, `IModuleRecord`, `IPackageManifest`) |
| `com.sun.source.doctree` (`DocCommentTree`, `BlockTagTree`, `InlineTagTree`) | `@tsdocurator/core/doctree` (the comment tree: block and inline nodes) |
| `jdk.javadoc.doclet` (`Doclet`, `DocletEnvironment`, `Taglet`) | `@tsdocurator/core/plugin` (`IPlugin`, `TPluginHooks`, `ITagHook`) |
| `javax.tools.DocumentationTool`               | `build(config)`, `run(argv)` in `@tsdocurator/cli` |
| `-Xdoclint`                                   | `tsdocurator lint`                              |
| the standard doclet (HTML output)             | `@tsdocurator/site`                             |
| `javac`'s front end and `Elements` / `Types` utilities | the project's TypeScript program and its checker |
| `{@link package.Class#member(Type)}`          | `{@link @scope/pkg/path:Class#member(Type)}` (§7.1) |

The first plans used other names, such as `IJSDoc`, `JSDocParser` and `createTypeInfo`. They showed the idea, and the API does not have them.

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
| `@since`, `@version`, `@author`       | Yes. `@since` gets a "new in version" filter, which works with the docs of each version (§16) |
| `{@code}`, `{@literal}`, `{@value}`, `{@linkplain}`, `{@inheritDoc}`, `{@summary}`, `{@index}` | Yes, as built-in tags (plus the JSDoc and TSDoc equivalents) |
| Reference syntax `Class#member(Type)` | Yes (§7.1)                                                                |
| Serialized form                       | No (Java-specific)                                                        |
| Javadoc command-line flags            | No copies. The config comes first, and the flags of the command have names of their own. |

## 3. Packages

All packages are in the scope `@tsdocurator`. The repository is a pnpm workspace.

| Package                          | Purpose                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `@tsdocurator/core`                 | Model, comment tree and parser, extractor (on the checker), linker, plugin interface. Subpaths: `/model`, `/doctree`, `/extractor`, `/linker`, `/plugin` |
| `@tsdocurator/program`              | Makes one program for each project with the TypeScript of the project. Runs the projects one at a time or in workers |
| `@tsdocurator/workspace`            | Workspace discovery, project roles, module tree                                             |
| `@tsdocurator/resources`            | Resources, assets, examples (`*.example.md`, `EXAMPLES.md`, `@example`)                      |
| `@tsdocurator/runner-protocol`      | The runner protocol: message schema, fixtures, conformance runner, client                   |
| `@tsdocurator/runner`               | The reference server of the runner protocol                                                 |
| `@tsdocurator/protected`            | The reference content server of the protected pages, its rules (OpenAPI) and a check for other servers (§9.4) |
| `@tsdocurator/site`                 | The default generator: the static multi-page site                                          |
| `@tsdocurator/theme`                | The default design system: tokens, CSS, icons, fonts, components                            |
| `@tsdocurator/cli`                  | `tsdocurator build | json | lint | serve | i18n | create-app | doctor`, the config loader and its JSON Schema |
| `@tsdocurator/plugin-*`             | Optional plugins (§4)                                                                       |
| `@tsdocurator/app`                  | The templates of framework projects, their client, and the writer of the generated zone (§18) |

## 4. Plugins

A plugin is an object with a name and one or more *hooks* **(P-013)**. The function `createModel` takes them in its option `plugins`. The config has no list of plugins yet. The hooks of the workspace and tag plugins work, and the others are a plan. Plain TypeScript and JavaScript projects need **no plugins**. There is **one input path**: the program.

| Plugin kind      | Hook (draft)                                    | Built in                                                   | As plugins (examples)                                   |
| ---------------- | ----------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------- |
| Workspace        | find projects, read their manifests              | pnpm, npm, yarn classic, yarn berry (node_modules and PnP), bun, TypeScript project references | Nx, Rush, Lerna, Deno workspaces              |
| Program          | create the program for a project                 | the project's TypeScript (`.ts .tsx .mts .cts .js .jsx .mjs .cjs`) | Vue (through `@vue/language-core`, the way `vue-tsc` builds its program), Svelte, Astro (after alpha) |
| Surface          | read framework meaning (decorators, calls) into surfaces | none                                             | Angular, NestJS, Vue, React, TypeORM, Lit (after alpha) |
| Tag              | parse and render a custom tag (a taglet)        | Javadoc tags, plus the JSDoc and TSDoc tags in use         | `@openapi`, `@route`, project tags                      |
| Resource format  | turn a file into resource content                | Markdown                                                   | MDX, HTML, Jupyter notebooks, AsciiDoc                  |
| Spec             | read an external spec into the model             | none                                                       | OpenAPI, AsyncAPI, GraphQL SDL                          |
| Model format     | import or export another model format            | none                                                       | API Extractor `.api.json`, TypeDoc JSON                 |
| Generator        | turn the model into output (a doclet)            | `@tsdocurator/site`                                           | Markdown, JSON, framework projects                      |
| Runner transport | carry runner protocol messages                   | WebSocket, HTTP + SSE                                      | WebTransport                                            |
| Theme            | give or extend the design system              | `@tsdocurator/theme`                                          | user design systems, icon sets                          |

## 5. Pipeline

```text
config ─► 1 Discover ─► 2 Program ─► 3 Diagnose ─► 4 Extract ─► 5 Comments ─► 6 Link ─► IDocModel ─► 7 Generate ─► 8 Write
          workspace,    one TS        errors stop   exported     doctree +     checker   (JSON,       generator
          roles         program per   the project   symbols via  tag plugins   resolves  schema'd)    plugin
                        project       (clean only)  the checker               references
```

1. **Discover** the projects with workspace plugins, and give each one a *role* (§6.2).
2. **Program** (`@tsdocurator/program`, **P-031**). Create one TypeScript program for each project, from its `tsconfig.json` or `jsconfig.json`, with its own TypeScript (§20). tsdocurator emits nothing, so the value of `noEmit` has no effect. A framework project uses a program plugin.
3. **Diagnose.** Collect the errors of the program. A project with errors is **not documented**. The build lists its errors and continues with the other projects. A link into the project is an unresolved link.
4. **Extract** with the checker of step 3. Walk the exports of each entry point and barrel, and read each symbol. A symbol has a kind, modifiers, a signature, type parameters, heritage, members, overloads, decorators, defaults and a position. A type that the source writes is printed **as written**. The checker gives each other type, with the name of an alias where TypeScript knows one.
5. **Parse comments** into the comment tree: Javadoc tags, the JSDoc and TSDoc tags in use, and tag plugins.
6. **Link** `{@link}`, `{@linkplain}`, `@see`, `{@inheritDoc}` and every type reference, **through the checker** (no separate resolver). Choose the canonical pages, and make the keys of the translations. A reference that the checker cannot resolve is a diagnostic.
7. **Generate** with a generator plugin (default: the site).
8. **Write files.** `tsdocurator json` stops after step 6 and writes the model.

tsdocurator releases the program after step 6, so each worker has only one program in memory (§20).

**How links resolve.** The checker resolves links during step 4, while the program exists. The extractor lists every reference with its place, and the linker (step 6, with no compiler) resolves the rest. It first tries an import path in the module trees, a web address, the current class (`#member`) and the exports of the current file. Then it looks for a top-level name that only one symbol has, in the project and then in the workspace. A parameter list (`format(string)`) or a TSDoc overload number picks a signature. A reference that nothing resolves is an `unresolved-link` diagnostic, and two or more candidates give `ambiguous-link`.

**Inherited docs.** `{@inheritDoc}` copies the comment of the named symbol, or of the overridden member when no symbol is named. A member with no comment that overrides or implements a documented member inherits its comment, as in Javadoc. Block tags that the member does not have (`@param`, `@returns` and others) come from the source.

## 6. Workspace

### 6.1 Package managers

Built in: **pnpm** (the default, and what this repository uses), **npm**, **yarn classic**, **yarn berry**, **bun**. All but pnpm use the `workspaces` field of `package.json`. Yarn berry with Plug'n'Play has no `node_modules`, so a program must find its modules through `.pnp.cjs`. Nx, Rush, Lerna and Deno workspaces are plugins. Turborepo needs no plugin because it uses the package manager's workspace. **(P-023)**

### 6.2 Project roles

A monorepo mixes libraries and applications **(P-012)**:

| Role          | Typical folders                     | What is documented                                                         |
| ------------- | ----------------------------------- | -------------------------------------------------------------------------- |
| `library`     | `packages/`, `modules/`, `libs/`    | The public API: `exports` entry points and the barrels they reach          |
| `application` | `apps/`, `app/`                     | Its source by folder (nothing is "public"). Its `tsconfig.json` is used as it is. Surfaces come after alpha (§8). |
| `tool`        | any, with a `bin` field             | Like an application. CLI commands come after alpha                              |
| `ignored`     | `e2e/`, `fixtures/`, `examples/`    | Nothing                                                                    |

The first of these sources with an answer gives the role: the config, a workspace plugin (Nx `projectType`), the folders of the table, and hints. A hint is `private: true` with no `exports`, a dependency on a framework, or a `bin` field.

### 6.3 Module tree and navigation

Recommendation **(P-024)**:

- **Two sidebar views.**
  - *Imports* (default for libraries) shows the package, its public entry points, and the barrels that each one reaches, by folder. An entry point is a subpath of `exports`, mapped back to its source file.
  - *Files* (default for applications) shows the source folders as they are on disk. A folder with no barrel shows as a *directory* node.
- **Barrels.** The default barrel names are `index.{ts,tsx,mts,cts,js,jsx,mjs,cjs}`, and the config can add names (`mod.ts` for Deno). Any file that has only re-exports also counts as a barrel.
- **Internal barrels** are the ones that `exports` does not reach. *Imports* hides them, and *Files* shows them with an `internal` badge. The option `visibility` controls them. `all`, the default, shows also the symbols that only the package itself uses. `public` shows what the entry points export, with no `@internal` symbol. The filter works on the model before the plan of the site, so no page, search index or card has the other symbols.
- **Module pages (B-003).** Every module of the *Imports* view has a page: the entry points, and the barrels that they reach. The page has the file overview, the barrels under the module, and a link to each symbol that the module exports. A project with no entry points, such as an application, shows its *Files* view in the same place. It leaves out a file that exports nothing and has no overview. The name of a barrel is its folder, relative to the module above it.
- **Canonical page.** The page of a symbol is at the import path that a user writes. That is the public entry point with the shortest path that exports the symbol, or the one that a `@canonical` tag or the config names. The page lists the other paths under "Also exported from".

  An application and internal code have symbols that no entry point exports. The page of such a symbol is at the nearest barrel above its declaration that exports it, else at its file. An `export * as name` gives a page such as `text.padStart` on the entry point, before any barrel.
- **Re-exports** (`export *`, `export { a as b }`, `export * as ns`) go through the checker. A conflict or a cycle is a diagnostic.
- **Mapping `exports` to source.** `exports` points at built files (`./dist/index.js`). The program maps them back to source through the `tsconfig.json` (`rootDir` → `outDir`). When `rootDir` is not set, the source root is the folder that all source files share. A `development` or `source` condition that names the source file is tried first. A wildcard target with no code extension (an asset folder such as `./fixtures/*`) that matches nothing is skipped. Declaration maps and a config mapping are not used yet.
- **Projects and configs.** A project is a package. It uses the `tsconfig.json` or `jsconfig.json` in its folder, else in the nearest parent folder. So several packages can share one config, as the 20 packages of WebKrnl do. The config is extracted once, and each module tree reads only the files in the folder of its project.
- **Test files.** The module tree leaves out `**/test/**`, `**/tests/**`, `**/__tests__/**`, `**/*.spec.*` and `**/*.test.*` by default, because a `tsconfig.json` often includes tests.
- **Module ids.** An entry point has its import path as id (`@scope/pkg/collections`). A file has the package name and its path (`@scope/pkg/src/text/index.ts`). A folder has the same form with a `/` at the end.

## 7. The model

The model is plain, serializable data with a versioned JSON Schema **(P-001)**. It follows Javadoc's element model, not API Extractor's. Other formats (API Extractor `.api.json`, TypeDoc JSON) are export or import plugins.

This is the first draft of its shapes. The types of `@tsdocurator/core/model` are the current ones:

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
- **Grammar.** The full grammar is in the file overview of `packages/core/src/doctree/reference/reference.ts`. These are its main rules:
  - The import path ends at the `:` outside quotes and nested parts. A path has only one such `:`. An optional scheme such as `node:` stays in the path: `node:fs:readFile`.
  - `@scope/pkg:` with nothing after the colon refers to the module itself.
  - `default` is the name of a default export.
  - A name that is not an identifier is quoted, with `\"` and `\\` as escapes: `"my-name"`.
  - A member can be a computed key in brackets: `Iterable#[Symbol.iterator]`.
  - Parameter types are kept as written. Commas inside `<>`, `()`, `[]` and `{}` do not split them: `Foo#bar(Map<string, number>)`.
  - A parameter list after the last name picks an overload of a function: `format(string)`.
  - In `{@link}`, the target ends at a `|` (TSDoc) or at the first space outside the parameter list (Javadoc and JSDoc). The rest is the label.
  - A TSDoc reference keeps its numeric overload selector (`:1`, `:member(1)`) as an overload number. The Javadoc form has no overload number, so `formatReference` drops it.

**Symbol kinds:** package, module (TS), module (JS), directory, namespace, class, interface, type alias, enum, enum member, function, method, generator, constructor, accessor, field, parameter, variable, type parameter, decorator, keyword, array, object, union. Surfaces add (after alpha): component, endpoint, route, command. **Modifiers:** private, protected, public, static, readonly, abstract, async, exported. Release tags (`@public`, `@beta`, `@alpha`, `@internal`, `@deprecated`) are separate.

The model comes from the source, so it has the decorators, the defaults of parameters, `async`, generators and the types of `private` members.

## 8. Applications and framework code

> **Scheduled after alpha (Q-33).** Until then, an application is documented from its program like a library with `visibility: "all"`. tsdocurator uses its `tsconfig.json` **as it is**, with no change.

- **Framework files.** A program plugin makes the program as the type checker of the framework does. For Vue, it uses `@vue/language-core`, as `vue-tsc` does. Svelte and Astro have similar tools. Positions map back to the original file.
- **Decorators** are in the model (§7) with their arguments as source text and, when they can be computed, as values. Surface plugins turn known decorators and calls into surfaces: Angular components and routes, NestJS endpoints, TypeORM entities, Lit elements, Vue and React components.
- **OpenAPI.** A spec plugin reads OpenAPI 3 documents, from the config or from `@nestjs/swagger`. The NestJS surface plugin can also find endpoints from decorators. The page of an endpoint has a "Try it" panel. It sends the request to a server of the config, directly or through the runner (§15).
- CoffeeScript and Flow need a program plugin.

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
  - *From disk* (`file://`, like Javadoc): the pages, the navigation, the search and the themes work. A banner says that some features need a server, and links to a guide.
  - *Over HTTP* (any static host, `tsdocurator serve`, or another local server): all features.
- **Landing page.** `<version>/<locale>/index.html` shows the root README, and then the packages. The config can name a Markdown file or an HTML file in its place (`landing`). An HTML file goes into the page as it is, because it comes from the owner of the site. Its links and images are resolved as in a document.
- **Sign-in (optional).** The config turns it on. It uses `@webkrnl/security` with handlers of the user (for example for OIDC), and it can protect the whole site or some files. A static host cannot keep a file secret, so a protected page comes from another server (§9.4).
- **Header links** (Store, Blog …) and their hover descriptions come from the config. Labels are translation keys.
- **News feed.** A URL that returns JSON (tsdocurator's feed schema), HTML (a fragment) or Markdown (entries with front matter). The page reads it at run time. When that fails, the page shows the copy of the build.
- **Responsive** from watch size to 4K, in the four themes of the design deck ([`DESIGN.md`](DESIGN.md)).
- **Checked in a browser.** `pnpm check:site` opens a built site in Chrome at the four sizes in the four themes. It runs axe-core (WCAG 2.2 A and AA) and looks for a page that scrolls sideways. It also writes a review page with the slides of the deck.

### 9.3 Components

The parts of a page that a reader can use are plain HTML with the class prefix `tdc-` and the scripts of the site **(P-004)**. They are the sidebar tree, the search, the hover card, the playground, the Appearance panel, the pickers for language and version, and the icon notice. A framework project (§18) uses the same parts.

### 9.4 Protected content

tsdocurator **(P-021, P-025)** defines a small contract, and the user runs the server. A static host gives every file to every reader, so the public output has no protected text.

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

**The split.** The generator filters the **model**, not the pages. `publicModel` removes the protected projects, modules, symbols, documents, examples and files, and each record of them. The public pages and data files come from the rest. So a new kind of page or data file cannot leak a protected part by mistake. Then the generator makes the complete site from the whole model. A file that is the same in both goes only to the public folder.

| The public folder has                         | Mark on `<html>`  | A signed-in reader gets                            |
| --------------------------------------------- | ----------------- | -------------------------------------------------- |
| A page with nothing protected                 | none              | The same page                                      |
| A page whose complete version has more, such as the A–Z index | `data-has-more` | The complete page from the content server |
| For a protected page: a page that asks for a sign-in | `data-locked` | The complete page from the content server          |

- Both plans use the same addresses, so a link works before and after the sign-in. This makes the addresses public (R-27).
- The search index, the navigation, the hover cards and the list of the pages exist two times when they differ. The complete ones are data of the content server.
- With `**`, only the guide about pages from disk is public.
- One folder cannot be in the other one. The build then stops with exit code 2.

**The page.** `sign-in.js` loads only on a site with a sign-in. A reader with no session on a public page sends nothing to the identity server.

1. It starts `@webkrnl/security` with the handlers of the owner, with no storage of tokens. `localStorage` has only a mark that a session exists.
2. It calls `restore`. With no session, it shows the button, and `login` starts the session.
3. It asks for `<content>/<path of the page>` with `Authorization: Bearer <token>`. After a 401 it calls `refresh`, and asks one more time.
4. The complete page takes the place of the document, and its scripts start again. The module stays loaded, so the token stays in its memory.

An image or a data file cannot send a token on its own. So the complete page names those files in `data-tdc-src` and `data-tdc-href`, and the script gets them and gives them to the page as `blob:` addresses.

**The contract** is `openapi.json` of `@tsdocurator/protected`. `checkContentServer` asks any server, and tells which rules it keeps. `protectedContent` is the reference middleware for Node.js, Express and Connect. It checks the token before it looks for the file, so a reader without a token gets 401 for every path. The function `verify` of the site owner checks the token.

`pnpm check:sign-in` builds a fixture with protected parts, starts the site and the content server on two origins, and signs in with Chrome.

### 9.5 Viewing from disk

A browser limits a page from `file://`. Chrome blocks ES modules, workers and `fetch` of local files, and each browser has its own rules for storage. So the static site has two layers:

| Layer        | Loaded as                                         | Works on `file://` | Gives                                                                  |
| ------------ | ------------------------------------------------- | ------------------ | ---------------------------------------------------------------------- |
| Base         | Classic `<script>` files and data as `.js` files that register with a global (`window.__TDC__`), like Javadoc's search index | Yes | The sidebar tree, the search, the hover cards and the theme before the first paint. The Appearance panel saves the choices where the browser permits it |
| Enhanced     | ES modules, WebKrnl, workers                      | No (HTTP only)     | Search in a worker, settings through `@webkrnl/state`, translation at run time, caching, the playground, sign-in |

- The base layer checks `location.protocol`. On `file:` it shows the **limited-mode banner** and does not load the enhanced layer.
- The reader can close the banner. It links to a **guide page** of the site that also works from disk. The guide shows how to start a local server: `npx tsdocurator serve`, `npx vite <folder>` (with no Vite project), `npx http-server <folder>`, `python -m http.server`, and the VS Code Live Server extension.
- Each data file is there one time, as `.js`. The enhanced layer reads the same files.

## 10. Design system and theming

**Two levels** **(P-005)**:

1. **Author level.** The site owner keeps the default design system (`@tsdocurator/theme`), extends it, or replaces it in the config. A design system is a folder with the tokens (`tokens.json`), the fonts, the icons with their map (`icons/map.json`), and the CSS. The tokens have the `TokenSet` shape of WebKrnl. The CSS takes its values from the tokens. The owner also fixes the **runtime set**: which accents, surfaces and other options a reader can pick.
2. **Reader level.** The Appearance panel changes the theme with the options of that runtime set. `@webkrnl/state` saves the choices, and `renderThemeScript` applies them before the first paint.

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
| Liquid glass   | tsdocurator extension                       | A switch of its own. It cannot be on with high contrast: when one goes on, the other goes off. |

The extensions live in a tsdocurator layer over `@webkrnl/branding` (extra preference keys and token modes), so they can move into WebKrnl later.

**Tokens and CSS.** `@tsdocurator/theme` keeps the four deck themes in `tokens.json` (WebKrnl `TokenSet`: `base` is light, then the `dark`, `contrast` and `darkContrast` modes). The build writes one style sheet, `assets/css/site.css`. It has the token CSS from `renderThemeCss` of WebKrnl, the liquid glass, the icon classes and the component CSS. Its cascade layers are `tdc.reset`, `tdc.tokens`, `tdc.base`, `tdc.layout`, `tdc.components` and `tdc.responsive`. A style sheet of the project with no layer wins over all of them.

`assets/js/theme.js` is `renderThemeScript` of WebKrnl and a part of tsdocurator. That part sets the `data-file` mark for pages from disk, the choice of the glass, and the closed icon notice. The theme reaches WebKrnl through an adapter (`src/webkrnl.ts`) because of B-001.

**Reader options.** The Appearance panel saves the WebKrnl options to `platform:theme`, the key of the Design System of WebKrnl. It saves the tsdocurator options (accent, text style, surfaces, layout width, glass) to `tdc:appearance`. Each tsdocurator option is a root attribute (`data-accent`, `data-text-style`, `data-surfaces`, `data-width`, `data-glass`). Over HTTP, the enhanced layer starts WebKrnl's Settings and Design System with the saved choices as defaults, and the panel saves through them. The Design System writes through an adapter root that passes only the theme attributes and the font sizes.

**Liquid glass (Q-44).** The values of the glass are translucent panels, the gradient of the page, and the `glass.*` tokens. They are in the dark mode, and in a rule for the light theme.

| Token                                 | What it sets                                                               |
| ------------------------------------- | -------------------------------------------------------------------------- |
| `glass.on`                            | 1 with the glass, else 0. The style sheet uses it in `calc()`, for the parts of the layout that change. |
| `glass.blur`, `glass.saturate`        | The blur and the colors of what is behind the glass.                       |
| `glass.contrast`, `glass.brightness`  | The limit of what is behind the glass, so that text stays readable.        |
| `glass.rim`, `glass.sheen`            | The light on the edge, and the light on the surface.                       |
| `glass.scrollbar`                     | `auto` with the glass, so that the scroll bars get the style of the theme. |

Every panel color has a `-solid` token. One rule of `glassCss` sets the solid colors, no gradient and `glass.on: 0`. It applies for `data-glass="off"`, for a browser with no `backdrop-filter`, for forced colors, and for a device that asks for less transparency (R-26). A reader can still turn the glass on after that last one.

The glass of the header is on a `::before`. An element with `backdrop-filter` limits the blur of its children. With the glass on the header itself, a menu of the header blurs only the header. The page goes on under the header only in a browser that can style its scroll bars (`::-webkit-scrollbar`). In Firefox, the page starts below the header.

**Fonts.** By default, the site serves its fonts itself (Instrument Serif, Wire One, JetBrains Mono). They come from the `@fontsource` packages, and each version has a copy in `assets/fonts` with the licenses. So a page does not wait for another server (Q-58). Custom fonts come from the config (a URL or local files). The theme option `fonts` takes a URL, or `false` for no fonts of the theme.

**Icons.** The only built-in set is `@jetbrains/icons`. These icons belong to their owners. Do not use them in a licensed design, and do not claim them as your own. A banner on the site, a warning of `tsdocurator build`, the README and the docs of the theme say this. There are two ways to change icons **(P-029)**:

- **In the config:** `theme.icons` replaces the whole set. `theme.iconOverrides` replaces single icons by name.
- **In the generated site, one by one, with no rebuild:** each icon is its own file (`<version>/assets/icons/<name>.svg`). `<version>/assets/icons/map.json` gives the file and its `source` for each symbol kind, modifier and UI action. Replace the file, and set its `source` in the map.

The banner and the build warning show while any entry in the map still has `"source": "@jetbrains/icons"`.

Pages show an icon as `<span class="tdc-icon tdc-i-<name>">`. The CSS paints `assets/icons/<name>.svg` as a mask in the text color, so icons follow the theme. Browsers do not load masks from `file://` (they need CORS), so from disk the icons are plain images, inverted in the dark themes.

The banner is in the HTML, so readers see it with no script. Over HTTP, the base script reads `map.json` again and removes the banner when no default icon is left. So a new icon in the generated site needs no rebuild. From disk the base script cannot read the map, so the banner stays until the next build.

## 11. Search

Built at generate time, one index per locale and version, over **symbols, surfaces and local resources**. It loads on first use and runs in a worker **(P-008)**. Remote resources are a later option.

- **Index:** `<version>/data/search/<locale>.js`, a classic script. It has compact tables (kinds, folders, pages, places, owners) and one row, `[name, owner, kind, page, anchor, place]`, for each package, module, site page, symbol and member. Private members are left out, as on the pages. Resources and their `##` and `###` headings join as the kinds `resource` and `section`, and examples as `example`.

  The script has a packed form: folders and owners are tables, and a row leaves out what it shares with the row before it. The engine unpacks it before the first query. Surfaces join when they are built.
- **Engine:** `assets/js/search-core.js`, a small custom engine. A term can match the whole name, its start, or the start of a word in it (camelCase, `_`, `.`). It can also match its initials (`pq` → `PriorityQueue`), a part of it, the owner of a member, or the module. Every term must match. Main kinds rank first, then shorter names.
- **Where it runs:** from disk, on the page. Over HTTP, the enhanced layer runs it in a worker (`search-worker.js`). The worker also loads the data of the hover cards and sends the summaries of the results. So the page parses nothing large while the reader types.
- **Interface:** the search field of the deck header. It is a search landmark with a label, a status line for screen readers, and the results as links. The keys are the arrows, Escape, `/` and Ctrl+K. On tablets and phones a button opens it. With no script, the form opens the A–Z index.

## 12. Internationalization and localization

- **All text is translatable:** UI, doc comments and resources **(P-019)**.
- The source code and resources of a project are written in **one source language** (`locales.source`, can be overridden per path).
- `tsdocurator i18n extract` writes one catalog per target locale with stable keys, such as `sym:<SymbolId>#summary`, `sym:<SymbolId>#param:<name>` and `res:<path>#<blockHash>`. Each entry has a hash of its source text, so tsdocurator finds a stale translation.
- Catalogs use ICU MessageFormat and load through `@webkrnl/branding`. Other formats (XLIFF, PO) are plugins.
- A resource can also be translated as a whole file (`ARCHITECTURE.fr.md` or `fr/ARCHITECTURE.md`).
- A part with no translation shows the source text with a "not translated" mark.
- Locale formatting uses `Intl`. Right-to-left locales set `dir="rtl"`, and the CSS uses logical properties.

### 12.1 Parts of the translation

- **UI text.** Every string of the pages and their scripts is an ICU message with a key, such as `nav.tree` or `search.results`. tsdocurator ships `en`, `fr` and `ar` catalogs (`packages/site/i18n/`). A project catalog can change any message in its `ui` section. The lookup order is the project catalog, the tsdocurator catalog of the locale, of its language, of the source locale, then English. `parseMessage` and `formatMessage` of `@webkrnl/branding` compile and format the messages. The scripts of the page get the compiled messages that they use in `<version>/data/i18n/<locale>.js`, and format them with a small ICU formatter (plural, select, `#`).
- **Content.** `tsdocurator i18n extract` writes `<catalogs>/<locale>.json` with one entry for each part of each comment that the site shows: `{ source, hash, text, stale? }`. The hash is the first 12 hex digits of the SHA-256 of the source text.
  - **Deviation:** a content entry is the text of a doc comment, not an ICU message. A doc comment has `{@link}` tags, code spans and Markdown, and the ICU syntax (`{`, `}`, `'`) has another meaning for the same characters. tsdocurator parses the translation as a comment. Each link gets the place of the source link with the same target, so the links work.
  - An inherited comment has the keys of the symbol it comes from, so a translator writes it one time. Private members are not in the catalog.
  - Resources (`res:<path>#<hash>`) and whole-file translations are in the same catalog (§13.2).
- **Pages.** Each locale gets `<version>/<locale>/…`, its cards, its search index and its messages. The navigation data is shared: its paths are relative to the locale folder. Each page has `lang`, `dir`, `hreflang` alternates and a language picker. The root page picks the locale from `navigator.languages`: an exact match first, then the language. With no script, it goes to the source locale.
- **Scripts and directions (R-28).** For Arabic, Hebrew, CJK, Thai, Devanagari and Cyrillic, the CSS puts the Noto font of the script first. These files are large, so the pages in such a language load that font from Google Fonts. Arabic and the other connected scripts get no letter spacing. Code, signatures and symbol names stay left to right. Arrows turn on right-to-left pages.

## 13. Resources

- **Where from:** the folders of the config with every folder under them, the README of the root and the READMEs of the packages. The build also copies the local files that they link to (images, icons, videos).
- **Formats:** Markdown is built in. MDX, HTML, notebooks and others come through resource-format plugins.
- **Special layouts:** front matter `type` picks a layout: `architecture`, `plan`, `roadmap` (timeline), `milestones` (status table), `conventions`, `tutorial` (steps), `changelog`, `guide`. A resource has no symbol relations, so it gets a simpler page than a symbol.
- **Versioned** with the site (§16). Resources can link to symbols with `{@link}`.

### 13.1 Parts of a resource page

- **`@tsdocurator/resources`.** `discoverResources` finds the READMEs and the Markdown files of the resource folders (config `resources`, default `docs/`), then follows their local links. `renderMarkdown` renders them with markdown-it (A-43). The model gets `resources` (the source text, the front matter, the title and the layout) and `assets` (the files to copy). Every path is relative to the workspace root (R-06).
- **Links.** A link to another resource goes to its page, with its anchor. The ids of the headings are the ids of GitHub, so a link that works on GitHub works on the site. An image or another file goes to its copy in `<version>/files/<path>`, one copy for every locale.

  A link to a source file goes to the page of its module. A `{@link}` tag resolves with the rules of the linker (`resolveReference` of `@tsdocurator/core/linker`), and also by the name that an entry point exports. Some links have no target on the site: a missing file, a file out of the workspace, and a file that can hold secrets. Such a link becomes text and a diagnostic. The build never copies a file that can hold secrets.
- **Pages.** `resources/<path>.html` for each resource, and `resources.html`, the list of all, by folder. The header has a **Docs** link. On a resource page, the sidebar lists the resources by folder, and the rail lists the `##` and `###` headings.
- **Layouts.** `type` in the front matter, else the file name (`CHANGELOG.md`, `MILESTONES.md`, `ARCHITECTURE.md` and others), else `document`. Architecture, conventions and guide number their sections when the headings have no numbers. Plan, roadmap and milestones show a table with the status of each section. The status is the text after "Status" and a colon, with its state (done, active, planned, blocked). A roadmap adds a timeline, a tutorial numbered steps and their list, and a changelog the list of its versions.
- **Search.** The search finds a resource by its title, and each `##` and `###` heading by its text.
- **Doc comments** use the same renderer (`renderCommentMarkdown`): lists, tables, quotes, emphasis, links and headings. The site writes the nodes of the comment tree as Markdown again, with a placeholder for each inline tag, and renders the result. Headings go three levels down. Formatting elements of HTML stay when each one is closed, and other tags are text, so `Promise<T>` keeps its `<T>`. The HTML of a translation is always text (R-21).
- **Not yet:** resource-format plugins (MDX, HTML, notebooks) come with the plugin hooks after alpha.

**Code blocks (P-035).** `highlightCode` of `@tsdocurator/resources` writes every code block of the site: in doc comments, documents, examples and release notes. The base script gives each code block and each signature a button that copies the text. The build does not write the button, because it does nothing with no script. In the editor of the playground, the button copies the text of the reader.

```text
  code + language --> Shiki --> the role of each part --> <span class="tdc-string"> --> --ds-code-string
```

Shiki has a theme with a role in place of each color, so the HTML has only classes. The signatures use the same classes. With forced colors, a code block keeps its background and its colors (`forced-color-adjust: none`), because with one color for all parts, the colors show nothing.

### 13.2 Translated resources

- **Whole file.** `NAME.<locale>.md`, or `<locale>/NAME.md` beside `NAME.md`, is the translation of `NAME.md`, also for a README. It is not a resource of its own. Its links and images are read as those of the source. It wins over the catalog, so `i18n extract` lists no parts of that resource for that locale.
- **Is it up to date?** `sourceHash` in the front matter of the translation is the hash of the title and the body of the source. `i18n extract` prints the value. When the source changes, `lint` warns, and the page shows the translation with a notice and a link to the source. A stale entry of a catalog shows the source. A whole file does not, because one changed word must not hide a whole document.
- **Parts.** For the other resources, the catalog has one entry for each text part. A part is a heading, a paragraph, an item of a list or a cell of a table. The key is `res:<path>#<hash of the text>`. The structure of the page always comes from the source, so a translation cannot break it. Code blocks, blocks of HTML, and texts with only code, a package name or a version are not parts.
- **A changed part** has a new hash, so it has a new key. `i18n extract` compares it with the old parts of the same file. It moves the translation of the most similar one to the new key, with `"stale": true`. It removes an obsolete entry with no translation.
- **Fallback.** A document with no translation has one "not translated" note. In a document with some translations, each part that has none has its language, its direction and the note.
- **Section ids** are the ids of the source in every locale. So a link to `GUIDE.md#install` works in each of them, and the language picker keeps the section. A whole-file translation gets them when it has the same headings, and it keeps its own ids too. When the headings differ, `lint` warns.
- **Links between languages.** A link to `GUIDE.fr.md` goes to the French page. A link from `GUIDE.fr.md` to `GUIDE.md` goes to the page in the source language.
- **Status tables** find the status in the source text, and show the word for it in the language of the page.
- **HTML.** The HTML of a catalog entry is text, except formatting elements with no attributes, such as `<kbd>`, when each one is closed (R-21). A whole-file translation is a file of the repository, so its HTML stays (A-09).

## 14. Examples

**(P-010, P-032)**

- **Sources:** `@example` block tags in doc comments, and example files: `*.example.md` beside the code and `EXAMPLES.md` per folder in the WebKrnl format.
- **Source only.** The page shows the source code of an example. tsdocurator does **not** compile, run or check it.
- **Ready to run.** An author writes each example so that it runs as it is, with its `runtime` and its environment. This is a rule for the author, and tsdocurator does not check it. An optional `text output` block shows the expected output.
- **Editable** in the playground when a server is configured (§15.2).

### 14.1 Example files

- **Files.** `discoverExamples` of `@tsdocurator/resources` finds `EXAMPLES.md` and `*.example.md` in the folder of each project. It skips `node_modules`, `dist`, `coverage`, folders that start with a dot, and the resource folders, whose files are documents. The config option `examples` leaves files out, or turns the examples off. The model has `examples`: one entry for each file, with its title, its intro and its examples (id, title, runtime, description, source files, output, notes).
- **Format.** The WebKrnl format, read with tolerance. An example with no marker gets an id from its file and its title. An example with no `file=` and only one block of code uses that block as its entry point. A `*.example.md` with no marked `##` heading is one example. Each deviation is a warning: `example-marker`, `example-id`, `example-runtime`, `example-code`.
- **Place.** `NAME.example.md` is on the page of the module `NAME` beside it. `EXAMPLES.md` is on the page of the `index` module of its folder. So `packages/state/src/device/EXAMPLES.md` is on the page of the barrel `src/device`, and `packages/core/src/testing/EXAMPLES.md` on the page of `@webkrnl/core/testing`. When no entry point reaches that module, it has no page. Then the examples go to the nearest module above it that has one, and last to the page of the project.
- **Page.** The section **Examples** of a module page shows each file. Each example is an accordion with its runtime, its text, its source files and its output. The accordions start open on a page with four examples or fewer. A link to an example opens it. The HTML has no Run button (P-032). The playground adds one when the config has a server (§15.2).
- **Links.** The links of an example file follow the rules of resources (§13.1). A link to an example file goes to the page that shows it.
- **Search.** The search finds an example by its title.
- **Locales.** The titles and the texts of the examples are parts in the catalog, with the keys of resources (§13.2). The code and the output are never translated. An example file has no whole-file translation, because a copy of the code becomes old.

## 15. Playground and the runner protocol

**(P-009, P-017)**

- **No server, no run.** With no server in the config, the page shows the source of an example and its expected output, with no Run button.
- **With a server**, the server of the user **compiles and runs** the source of the example, through the **tsdocurator Runner Protocol**.
  - Server runtimes (node, deno, bun, or any other) run on the server and stream the output back.
  - The `web` runtime: the server compiles the example for the browser and returns the module. The page runs it in a sandboxed `<iframe>` with an opaque origin.
- **Environments.** At build time, the config gives one `package.json` per environment, with its dependencies. The site has the manifest and its hash. The server installs each environment one time and keeps it by its hash. It also supplies the packages of the workspace, from the registry or from source.

A runner can be in any language, such as Go, Python or Rust:

- **Envelope: JSON-RPC 2.0** **(P-017, Q-27)**. The Language Server Protocol and the Model Context Protocol use it too, and the runner protocol takes their conventions. An `initialize` request exchanges the capabilities, `$/cancelRequest` cancels a request, and notifications carry the output. There are no batches, and a receiver ignores unknown fields.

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

- **Transports:** WebSocket by default, one JSON-RPC message per frame. HTTP is the second choice, on the same host and path. A `GET` opens a stream of server-sent events, and its first event gives the address for the `POST` of each client message. WebTransport can come later as a plugin.
- **Versions:** the user who runs the server decides which runtimes and versions it offers. It reports them in the `initialize` result.
- **In the package `@tsdocurator/runner-protocol`:** a JSON Schema for the messages, valid and invalid fixtures, and a conformance runner.
- **Security is the server's job:** isolation (containers or micro-VMs), CPU, memory and time limits, no network by default, and rate limits. The client never sends secrets.

### 15.1 The protocol and a reference server

- **`@tsdocurator/runner-protocol`.** The types of the messages, the schema that `scripts/build-schemas.ts` makes from them, the fixtures, and `runConformance`: 29 rules on both transports. The tests put a proxy with 18 faults before the reference server, and each fault must break its rule.
- **`@tsdocurator/runner`**, with the executable `tsdocurator-runner`. It has the runtimes `node` and `web`.
  - **Compile.** Rolldown bundles the files of the example in memory. A file can import the other files, packages, and the modules of Node.js for `node`. An error has the file, the line and the column.
  - **Packages.** With `--workspace`, the import paths of the workspace go to their source through `resolveEntryPoints`, with no build. With `--environment`, the server installs a manifest one time with `npm install --ignore-scripts`. It accepts only the manifests that its operator gave.
  - **Isolation.** A run is a Node.js process with `--permission`. It cannot read other files, write, start a program or see the variables of the server. Its output does not show the paths of the server. **The network is open.** The server is documented as not hardened (A-31).
  - **Origins.** The server checks the `Host` and the `Origin` headers of both transports (R-61).
- **Not in the reference server:** type checks, and Vue, Svelte and Angular files. It also cannot run a package with no build whose `exports` do not lead back to `src`.

### 15.2 The playground of the page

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
- **A server on the computer of the reader.** Chrome asks the reader for permission when a public page connects to it. The page says so, and waits two minutes and not 15 seconds. When the reader refused, the status says how to change that.
- **Pages from disk** have no playground: the enhanced layer needs HTTP (section 9.5).
- **The watch layout** has no code (the deck), so it has no playground.
- `pnpm check:playground` checks a built site with the reference server in Chrome. It tests a reader, the sandbox, the HTTP transport, every example on `web`, and axe at four sizes in four themes.

### 15.3 The sandbox page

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
- **The build** writes the page to `<out>-sandbox`, beside the site and never in it. On the origin of the docs, a program can read the storage of the docs. For an address on this computer, the build writes nothing, because the reference server gives the page.
- **Two checks of the origin.** The page of the docs compares the address with its own origin before it asks the server for the module. The sandbox page has its own origin in its HTML, and it runs a program only there, and only for a parent on another origin. So a copy on the wrong host runs nothing, also when another site shows it in a frame.
- **The storage** is empty at the start of each run: `localStorage`, `sessionStorage`, IndexedDB, the cache, the files, the cookies and the service workers. The programs of one page share the storage, so a new run removes the frame of the run before it. When another tab holds a database open, the page says so.
- **An endless loop.** Stop removes the frame. Chrome then puts the next frame of the same origin in the process where the loop still runs, and that frame never answers. So the page of the docs tries again with a new frame after two seconds, which works. Chrome ends the process with the loop some seconds later.
- **The reference server** gives the page on its own port, with the host name `sandbox.localhost`. The name makes another origin, and such a name shares no cookies with `localhost` or `127.0.0.1`. The server refuses its own sandbox origin on both transports, so a program in the page cannot start a program on the server. `Content-Security-Policy: frame-ancestors` lets only the sites of the server show the page.
- **Another site is better than another origin.** A subdomain of the docs gets the cookies of the parent domain. It can also share a process with the docs, and then an endless loop stops the page of the docs. The reference server sends `Origin-Agent-Cluster: ?1`, which asks the browser for a process of its own.
- With no `playground.sandbox`, everything is as in section 15.2.

## 16. Versioned docs

Each build writes one version to `<base>/<version>/` and keeps the others (A-27). The version comes from `--version-name`, the config, or the version that the published packages share **(P-020, P-033)**. The version of a private root does not count. A separate command builds the docs of past releases ([16.4](#164-past-releases)).

### 16.1 The versions of a site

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
- **`?v=<hash>`.** The addresses of scripts, styles and data have a hash of the build. So a page never takes the files of another build from a cache (R-18). The hash covers all of these files together.
- **A build writes only the files that changed,** and removes the files that the new build does not have. The redirects of `latest/` rarely change, so most builds do not write them.
- **The date** is the date of the commit, not of the build, so two builds of one commit are equal. `SOURCE_DATE_EPOCH` wins over it.

The site of WebKrnl has about 2500 files and 110 MB for each version, and about 2300 small redirects (1.4 MB) in `latest/`.

### 16.3 The contract between versions

Nobody builds an old version again, so its scripts read a list that a newer tsdocurator wrote. Three rules keep that possible:

1. The fields of format 1 of `versions.json`, `data/version.json` and `data/pages.js` never change their names or their meaning. New fields can come.
2. A change that breaks rule 1 needs a new file name. The old file stays beside it.
3. A page address stays `<version>/<locale>/<page>`.

`pnpm check:versions` builds a fixture two times with changed code, and checks that the first version did not change. It uses the picker in Chrome over HTTP and from `file://`.

### 16.4 Past releases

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

**The choice.** The default is the newest release of each minor version, with no prereleases. When the newest release of a group has no commit, tsdocurator takes the next one. A group that has the docs of its newest release, or of a later one, needs nothing. So a second run builds nothing. A version on the command line wins over every option.

**The build of a release** has more limits, because an old release has old dependencies (R-60):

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

## 17. WebKrnl

tsdocurator uses [WebKrnl](https://github.com/tonyoruovo/WebKrnl) for these parts:

| WebKrnl                  | Use                                                                              | Where              |
| ------------------------ | -------------------------------------------------------------------------------- | ------------------ |
| `@webkrnl/core`          | The kernel that boots the groups below in the site (`Kernel`, `defineGroup`)     | Run time           |
| `@webkrnl/branding`      | Design System: token model, `renderThemeCss`, `renderThemeScript`, `resolveTheme`, `contrastRatio`. Translation: ICU catalogs (UI and content), locale negotiation | Build and run time |
| `@webkrnl/state`         | Settings: reader appearance, locale and version choices, banner dismissal. Storage: playground drafts, cached search indexes and model slices | Run time |
| `@webkrnl/transport`     | Network: news feed and data requests with retry and caching. Realtime: the transport of the runner protocol | Run time (Realtime: lazy) |
| `@webkrnl/security`      | Consent, which Settings needs. Auth: optional sign-in                            | Run time (Auth: lazy) |
| `EXAMPLES-FORMAT.md`     | Example file format                                                              | Build time         |

The names of these packages are from the canary of December 2026. Before it, each feature had a package of its own, such as `@webkrnl/design-system`. The id of a unit has its group: `state/settings`, `branding/design-system`.

**How tsdocurator gets WebKrnl (A-36):** always from the **canary build** (decided on 2026-12-26). WebKrnl publishes each canary as a GitHub release with one tarball for each package and a `manifest.json`.

- The catalog `webkrnl` of `pnpm-workspace.yaml` names the tarballs of one **dated** release (`canary-<date>-<time>`), not the moving tag `canary`. So the lockfile stays correct, and all packages have the same version, as their peer dependencies need.
- The CI job `webkrnl` checks out the commit of the same canary.
- `pnpm webkrnl:canary` reads the manifest of the newest canary and writes the tag and the commit. `pnpm webkrnl:canary --check` only tells if a newer one is out.
- WebKrnl keeps its newest 20 dated canaries. After that, the pinned tarballs are gone, so the pin must move often (R-14).

The published packages (npm, JSR and GitHub Packages, Q-26) are for users who take WebKrnl on their own. tsdocurator does not use them now.

The static site gets WebKrnl as files copied from `node_modules` into `assets/js/vendor/webkrnl/` at build time, not from a CDN, so the site works offline. The build copies only the modules that the site imports, and what they import (58 files, about 374 KB). The import map of the page names the entry modules (`VENDORED_MODULES` of `packages/site/src/vendor/vendor.ts`). A site with a playground has 11 more files, for Realtime. They load at the first run.

tsdocurator is the official documentation tool of the WebKrnl project, and will run in its CI (decided on 2026-12-26).

tsdocurator can extend WebKrnl, for example with the reader options of §10.

## 18. Framework projects

**(P-011, revised)**

- `tsdocurator create-app --framework <vue|react|svelte|astro|angular|vanilla>` writes a **separate project** with its own `package.json` and dependencies (default folder `docs-app/`). Its build makes a **single-page app**.
- **Ownership.** After creation the project belongs to the user. Later runs of tsdocurator write only to the *generated zone* (`src/tsdocurator/generated/` and `public/tsdocurator-data/`): data, route tables, types. Every generated file has a header that says so. `tsdocurator upgrade-app` brings the changes of a template into the files of the user, with a three-way merge (§18.2).
- **Same features:** the framework shows the same HTML, scripts and data as the static site. So the search, the themes, the translations and the playground are the same in every framework.
- **Built:** vanilla, Vue, React and Svelte on Vite, Astro, and Angular with the builder of its CLI. webpack variants come as plugins.

### 18.1 How it works

`generateSite` gives the parts of a page to a page writer. There are two:

```text
                           +--> HTML_WRITER   --> 1.0.0/en/tree.html        the static site
  pages.ts --> IPageParts -+
                           +--> RECORD_WRITER --> 1.0.0/en/tree.html.json   a framework project
```

So a page of an app cannot differ from the page of the static site. A record has the HTML of each part (`header`, `bar`, `sidebar`, `main`, `rail`, `social`). It also has the styles, the scripts and the attributes that the page needs.

```text
  index.html --> boot.js      the versions, the import map, the base script, the first record
             --> src/main     the framework starts, with the client of the generated zone
                   click --> client.js --> record --> the framework shows the parts --> mount()
```

- **One package.** `@tsdocurator/app` has all the templates, in place of a package for each one. A template is about 60 lines, and all of them use one client (`assets/client.js`).
- **Generated zone.** `manifest.json` has the hash of each file in `src/tsdocurator/generated/`. A build that finds another hash stops before it writes, unless `--force` is there. The folder `public/tsdocurator-data/` has the rules of the output folder of a static site: the marker `.tsdocurator-output`, and the other versions stay.
- **Routing.** The addresses are the addresses of the static site. `data-routing="query"` puts the path after `?`, for a server that cannot send `index.html` for every address. There is no mode with the path after `#`, because the docs use `#` for sections and for the drawers of small screens.
- **Another version or language** loads the document again. Each build has its own scripts and styles, and an old version keeps the ones that it was built with (R-18).
- **The scripts of the site** can start and stop for each page (`__TDC__.mount`, `unmount`). WebKrnl and the search worker stay for the same document.
- **Accessibility.** After a navigation, the title of the document changes, a status region announces it, and the focus goes to the main part.
- **Not documented.** Workspace discovery and the resources leave out each folder with `.tsdocurator/app.json`, so the docs do not document themselves.

### 18.2 Updates, sign-in and past releases

**Updates.** `.tsdocurator/app.json` has the first copy of each file of the template, and the values that filled it. `upgradeApp` compares three texts for each file:

```text
  base    the copy in app.json          base = yours                --> updated
  yours   the file in the project       base = theirs               --> kept, no line in the report
  theirs  the template of today         all three are different     --> merged, or conflict
```

- The command merges a text file line by line. A conflict gets the marks of git (`<<<<<<< yours`), so an editor can show it.
- It merges a JSON file key by key, because JSON has no place for a mark. A conflict keeps your value, and the report names both.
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
- One folder cannot have protected HTML pages and protected records. A build into such a folder stops with exit code 2.

**Past releases.** `tsdocurator releases build --app <folder>` builds each release into the project. It looks at the generated zone before the first install, so a changed file does not cost the time of a build. `routes.js` has the versions in the order of the version menu.

### 18.3 Svelte, Astro and Angular

A template is one, two or three layers of files. The last layer that has a file wins, and `_hosting.md` of a layer is the part of the README about servers:

```text
  shared/ --> vite/ --> vanilla/, vue/, react/, svelte/
          +-----------> astro/
          +-----------> angular/
```

- **Svelte** makes a signal from `docs.subscribe` with `createSubscriber`. `{#key}` gives each page new elements.
- **Astro** has no framework in the browser. `getStaticPaths` reads the records of the generated zone. So each address has a document with the title and the language of its page, and `404.html` is for the others. A `<template>` in the layout has the parts of a page, and a short script fills them from the client.
- **Angular** shows the HTML with a pipe that trusts it, because Angular removes ids and forms from other HTML. The HTML comes from the build, which escapes the text of comments (R-21). The document has no `base` element, because with one, a link such as `#main` leaves the page. So a folder of a domain needs `deployUrl` and the address of `boot.js`, not `baseHref`.
- **TypeScript.** The type checks of these three, and of Vue, need TypeScript 6. React and vanilla have TypeScript 7.

## 19. Configuration

Formats **(P-018)**: `tsdocurator.config.json`, `tsdocurator.config.yaml` / `.yml`, and `tsdocurator.config.{ts,mjs,js}` with a typed `defineConfig`. XML is not one of the formats. VS Code supports it only through an extension with an XSD, and then there are two schemas to keep equal.

**Editor support:**

- The JSON Schema is in the CLI package (`@tsdocurator/cli/schema/config.schema.json`). A script makes it from the TypeScript types of the config, so the two are always equal.
- JSON: `"$schema": "./node_modules/@tsdocurator/cli/schema/config.schema.json"` (offline and version-matched). After the first release, a [SchemaStore](https://www.schemastore.org) entry for `tsdocurator.config.{json,yaml,yml}` gives completion with no `$schema` line.
- YAML: the Red Hat YAML extension reads `# yaml-language-server: $schema=<path>` and SchemaStore.
- TS/JS: `defineConfig` gives types and hover docs.

The loader is `loadConfig` of `@tsdocurator/cli`. The schema `packages/cli/schema/config.schema.json` is generated from `ITsdocuratorConfig` by `scripts/build-schemas.ts`, and `pnpm check` checks that it is up to date. Every config is checked against it. The options of the user guide are in [`CONFIG.md`](CONFIG.md).

## 20. TypeScript version and runtime

- tsdocurator uses the **project's own TypeScript compiler API** to create the program (§5). It reads the `tsconfig.json` or `jsconfig.json` of the project. A JavaScript project needs `allowJs`, and `checkJs` for all JSDoc types.
- **TypeScript 7.** The native compiler does not have the JavaScript compiler API yet. A project that uses only TypeScript 7 also installs a TypeScript with that API, for example `@typescript/typescript6`. It names that package in the config (`typescript`). tsdocurator can use TypeScript 7 when its API is stable **(P-031)**.
- **Memory.** Each worker has one program in memory at a time, and releases it after the extraction of its project. The config sets the number of workers.
- The CLI runs on **the runtime the user invokes**: Node, Bun or Deno. The code uses only `node:` APIs that all three have. CI runs the tests on all three.
- **Versions are the user's responsibility (Q-31, decided).** tsdocurator does not set a lowest version of TypeScript. This section names the versions of the tests. At the start, tsdocurator looks for the APIs that it needs, and stops with a clear message when one is missing.
- **Tested TypeScript range:** 5.8.3 (the oldest) and 6.0 (the newest with the JavaScript API). For TypeScript 7.0.2, tsdocurator reports `no-compiler-api`. A new version of TypeScript can change the docs, so build the project and its docs with the same version.

## 21. Repository layout

```text
docs/                   these documents. CONFIG.md is the guide to the config file
packages/               the published packages: core, program, workspace, resources, site, theme,
                        app, cli, runner, runner-protocol and protected
packages/app/templates/ the templates of the framework projects
fixtures/               small monorepos for the tests: pnpm, npm, Yarn (three forms) and Bun
scripts/                the checks, the build and the release
tools/                  the website of tsdocurator and an ESLint plugin (not published)
```
