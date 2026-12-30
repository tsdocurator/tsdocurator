# How to

Short answers for each task. Every command here runs in a clone of this repository, as `pnpm tsdocurator <command>`. For your own project, install `@tsdocurator/cli` and use the same commands there.

**Start**

- [Prepare the repository](#prepare-the-repository)
- [Make the docs of your project](#make-the-docs-of-your-project)
- [Find and correct problems](#find-and-correct-problems)

**Write**

- [Write a doc comment](#write-a-doc-comment)
- [Add guides and other documents](#add-guides-and-other-documents)
- [Add an example](#add-an-example)
- [Translate the site](#translate-the-site)

**Change the site**

- [Write a config file](#write-a-config-file)
- [Change the look](#change-the-look)
- [Change the first page](#change-the-first-page)
- [Let a reader run the examples](#let-a-reader-run-the-examples)
- [Protect pages with a sign-in](#protect-pages-with-a-sign-in)
- [Make your own app for the docs](#make-your-own-app-for-the-docs)

**Publish**

- [Publish a version](#publish-a-version)
- [Publish a canary](#publish-a-canary)
- [Add the docs of past releases](#add-the-docs-of-past-releases)
- [Publish from a CI job](#publish-from-a-ci-job)

**Build on tsdocurator**

- [Use a package in your own tool](#use-a-package-in-your-own-tool)
- [Work on tsdocurator](#work-on-tsdocurator)
- [Release tsdocurator](#release-tsdocurator)

## Prepare the repository

You need Node.js 22.18 or later, and pnpm 11.

1. Clone the repository.
2. Install the packages:

   ```bash
   pnpm install
   ```

3. Check that the command works. This one reads tsdocurator itself:

   ```bash
   pnpm tsdocurator doctor .
   ```

To learn the tool with a small library, follow [Get started with `@tsdocurator/cli`](packages/cli/getting-started.md).

## Make the docs of your project

1. Install the packages of your project, and make sure that it compiles. tsdocurator does not document a project with compile errors.
2. Build the site. Give the path of your project:

   ```bash
   pnpm tsdocurator build ../my-project --out ../my-project/docs-out
   ```

3. Read it:

   ```bash
   pnpm tsdocurator serve ../my-project/docs-out
   ```

tsdocurator finds the projects of a pnpm, npm, Yarn or Bun workspace, and it also reads a repository with one package. It uses the TypeScript of each project. When a project has none, or only TypeScript 7, name one that the current folder has: `--typescript typescript`.

## Find and correct problems

| Command                          | Tells you                                                                          |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| `pnpm tsdocurator doctor <root>` | Why a project cannot be read: no TypeScript, no config, or compile errors          |
| `pnpm tsdocurator lint <root>`   | Problems of comments and documents: missing comments, links to nothing, wrong tags |

`lint` ends with exit code 1 when it finds an error. With `--strict`, a warning is enough. So you can use it in CI.

## Write a doc comment

tsdocurator reads TSDoc and JSDoc. Write the comment above the code:

````ts
/**
 * Adds a job to the queue.
 *
 * @param job - The job to add. See {@link Job}.
 * @returns The number of jobs in the queue.
 *
 * @example
 * Add one job
 * ```ts
 * queue.add({ name: 'build' });
 * ```
 */
````

- The text before the first tag is the summary. Lists show its first paragraph.
- `{@link Queue}` goes to a class, `{@link Queue#size}` to a member, and `{@link @strata/core!Queue}` to a class of another package.
- `lint` gives a warning for a tag that tsdocurator does not know. To add a tag of your own, define it in a `tsdoc.json` file beside the `tsconfig.json` of the project, or in a folder above it:

  ```json
  { "tagDefinitions": [{ "tagName": "@route", "syntaxKind": "block" }] }
  ```

## Add guides and other documents

Put Markdown files in the folder `docs/` of your project. tsdocurator adds them and the README of each package, and it follows their links to other Markdown files. The front matter can set the title and the layout:

```yaml
---
title: The plan
type: roadmap
---
```

[Resources](docs/CONFIG.md#resources) has the layouts and the rules for links.

## Add an example

Write an `EXAMPLES.md` in the folder of the code, or `<name>.example.md` beside a file. Each example has a heading, a marker, its code and its output:

````md
## Run the jobs in order

<!-- example id="queue/order" runtime="any" -->

```ts file=main.ts
console.log([3, 1, 2].sort().join());
```

```text output
1,2,3
```
````

tsdocurator does not run the code, so run it one time before you publish it.

## Translate the site

1. Name the languages in the config:

   ```yaml
   locales:
     targets: [fr, ar]
   ```

2. Write the catalogs:

   ```bash
   pnpm tsdocurator i18n extract ../my-project
   ```

3. Write the translation in each `text` of `i18n/fr.json` and `i18n/ar.json`. Then build.

A part with no translation shows the source text with a note. [Languages](docs/CONFIG.md#languages) has the rules.

## Write a config file

Put `tsdocurator.config.yaml`, `.json` or `.ts` in the root of your project:

```yaml
title: Strata
out: docs-out
workspace:
  roles:
    'examples/*': ignored
```

[The config file](docs/CONFIG.md) has every option, and the setup for completion in VS Code.

## Change the look

| To change            | Use                                                                  |
| -------------------- | -------------------------------------------------------------------- |
| A color or a size    | `theme.tokens`, for example `{ base: { color.primary: '#7a3db8' } }` |
| The colors of code   | `theme.tokens`, for example `{ base: { code.keyword: '#7a3db8' } }`  |
| The fonts            | `theme.fonts`                                                        |
| An icon              | `theme.iconOverrides`, or `theme.icons` for all of them              |
| Anything else        | `theme.css`, a file with your own CSS                                |
| The links at the top | `site.header.links`                                                  |

Check the contrast of a new color in light, dark and the two high-contrast themes.

[Make your own design system](docs/DESIGN-SYSTEM.md) has a complete example, the ways in code and in CSS, and the list of all tokens. The [cookbook](docs/COOKBOOK.md) has recipes for one part of the page, such as the header.

## Add your logo

Name the images in the config. The dark ones are not necessary:

```yaml
site:
  logo:
    file: brand/logo.svg
    dark: brand/logo-dark.svg
  favicon:
    file: brand/icon.svg
    dark: brand/icon-dark.svg
```

[Logo and favicon](docs/CONFIG.md#logo-and-favicon) has the rules.

## Move from TypeDoc, JSDoc or API Documenter

tsdocurator reads the same comments, so your code does not change. It reads the source, so it needs no build first.

1. Install `@tsdocurator/cli`, and run `npx tsdocurator lint`. It names each comment that the pages cannot show as you wrote it.
2. Write the config:

   | Before                         | In `tsdocurator.config.yaml`                                                     |
   | ------------------------------ | -------------------------------------------------------------------------------- |
   | TypeDoc `entryPoints`          | Nothing. The `exports` of each `package.json` give the entry points.             |
   | TypeDoc `excludeInternal`      | `visibility: public`                                                             |
   | TypeDoc `excludePrivate`       | Nothing. Private members are never on a page.                                    |
   | TypeDoc `name`, `out`          | `title`, `out`                                                                   |
   | TypeDoc `readme`               | `landing`. The default is the README of the root.                                |
   | TypeDoc `sourceLinkTemplate`   | `site.source`                                                                    |
   | TypeDoc `favicon`, `customCss` | `site.favicon`, `theme.css`                                                      |
   | TypeDoc `navigationLinks`      | `site.header.links`                                                              |
   | JSDoc `source.include`         | Nothing. The `tsconfig.json` or `jsconfig.json` of each project gives the files. |
   | `tsdoc.json`                   | Keep the file. tsdocurator reads its tags.                                       |

3. Write to a new folder. tsdocurator does not write into a folder with files of another tool.
4. Compare the pages, then remove the old tool.

[The docs of WebKrnl](docs/WEBKRNL.md) is an example of a monorepo with 20 packages.

## Change the first page

The first page shows the README of the root. To show another Markdown or HTML file, name it in the config:

```yaml
landing: docs/landing.html
```

An HTML page has the whole width. [The landing page](docs/CONFIG.md#the-landing-page) has the other options.

## Let a reader run the examples

tsdocurator never runs your code. A server that you supply does. To try it on your computer:

1. Start the reference server. Give it your project:

   ```bash
   node packages/runner/src/bin/bin.ts --workspace ../my-project
   ```

2. Put its address in the config of your project, and build again:

   ```yaml
   playground:
     server: ws://127.0.0.1:4280
     sandbox: http://sandbox.localhost:4280/
   ```

**Do not use the reference server for a public site.** Read [The playground](docs/CONFIG.md#the-playground) first.

## Protect pages with a sign-in

You need an identity server that gives tokens, and a server for the protected pages.

1. Write an ES module with your side of the sign-in. [Protected pages](docs/CONFIG.md#protected-pages) has one to start from.
2. Name the protected files in the config:

   ```yaml
   signIn:
     protect: ['packages/billing/**', 'docs/internal/**']
     handlers: docs/sign-in.js
     content: https://docs-content.example.com/
     form: password
   ```

3. Build the site. The build writes `docs-out` and `docs-out-protected`.
4. Put `docs-out` on your static host.
5. Put `docs-out-protected` behind a content server, such as [`@tsdocurator/protected`](packages/protected/getting-started.md). **Never put this folder on a public host.**

Some names stay public, such as the addresses of the protected pages. Read [what stays public](docs/CONFIG.md#protected-pages) first.

## Make your own app for the docs

The static site has options for the look and the first page. When you need more, make a project in Vue, React, Svelte, Astro, Angular or plain TypeScript, and change its code:

1. Write the project:

   ```bash
   pnpm tsdocurator create-app ../my-project --framework vue
   ```

   The project is in `docs-app`, in the root of your code. `--app` gives another folder.

2. Start it:

   ```bash
   cd ../my-project/docs-app
   npm install
   npm run dev
   ```

3. After a change of your code, write the docs again:

   ```bash
   pnpm tsdocurator build ../my-project --app ../my-project/docs-app
   ```

A build changes only the generated files. When you changed one of them, the build stops and names it. The options `--channel` and `--version-name` work as for a static site, and so does `signIn` in the config.

**To get the changes of a newer tsdocurator** in the files that are yours:

```bash
pnpm tsdocurator upgrade-app ../my-project --app ../my-project/docs-app
```

It keeps your changes, and prints one line for each file. A `conflict` needs a decision of yours. Commit the project first, so you can compare.

**To add the docs of past releases,** give the project in place of `--out`:

```bash
pnpm tsdocurator releases build --root ../my-project --app ../my-project/docs-app
```

See [Get started with `@tsdocurator/app`](packages/app/getting-started.md).

## Publish a version

Each build adds one version to the output folder, and the picker of every page lists it. The version is the one that your published packages share.

```bash
pnpm tsdocurator build ../my-project --out ../my-project/docs-out
```

- To name the version, add `--version-name 2.0.0`.
- When your packages have different versions, set `versionPackage` in the config to the package that gives the version.
- Copy the whole folder to your host. Keep the versions that are there already.

## Publish a canary

A channel is one folder that each build replaces:

```bash
pnpm tsdocurator build ../my-project --channel canary --out ../my-project/docs-out
```

## Add the docs of past releases

1. Look at the releases that tsdocurator finds in your tags, on npm and on GitHub:

   ```bash
   pnpm tsdocurator releases --root ../my-project
   ```

2. Build their docs. This installs the packages of each release, with no install scripts:

   ```bash
   pnpm tsdocurator releases build --root ../my-project --out ../my-project/docs-out
   ```

A second run builds only new releases. [Past releases](docs/CONFIG.md#past-releases) has the options, for example how to name the commit of a release with no tag.

## Publish from a CI job

A job starts with an empty folder, so it must get the published site first, build, and publish all files together. [Keep the old versions in CI](docs/CONFIG.md#keep-the-old-versions-in-ci) has a job for GitHub Pages.

## Use a package in your own tool

| You want to                               | Package                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| Get the whole model of a workspace        | [`@tsdocurator/cli`](packages/cli/README.md#library)                          |
| Read doc comments, or add a tag           | [`@tsdocurator/core`](packages/core/getting-started.md)                       |
| Read the symbols of a TypeScript project  | [`@tsdocurator/program`](packages/program/getting-started.md)                 |
| Find the projects of a monorepo           | [`@tsdocurator/workspace`](packages/workspace/getting-started.md)             |
| Render Markdown and find examples         | [`@tsdocurator/resources`](packages/resources/getting-started.md)             |
| Make a site from a model                  | [`@tsdocurator/site`](packages/site/getting-started.md)                       |
| Use or change the design system           | [`@tsdocurator/theme`](packages/theme/getting-started.md)                     |
| Make a framework project for the docs     | [`@tsdocurator/app`](packages/app/getting-started.md)                         |
| Write a server that runs examples         | [`@tsdocurator/runner-protocol`](packages/runner-protocol/getting-started.md) |
| Run examples on your computer             | [`@tsdocurator/runner`](packages/runner/getting-started.md)                   |
| Give protected pages to signed-in readers | [`@tsdocurator/protected`](packages/protected/getting-started.md)             |

## Work on tsdocurator

- Run every check before a commit:

  ```bash
  pnpm check
  ```

- After a change of the model, the config or the messages of the runner, build the schemas again: `pnpm build:schemas`.
- After a change of the site or the theme, check the pages in Chrome: `pnpm check:versions`, `pnpm check:sign-in`, and `pnpm check:site --site <folder>`.
- After a change of a `package.json` or of a file that a package has, run `pnpm check:packages`.
- After a change of the site, the extractor or the linker, run the tests of WebKrnl too. They need a checkout with its packages:

  ```bash
  WEBKRNL_DIR=../WebKrnl pnpm vitest run packages/{program,workspace,cli,runner}/test/webkrnl.spec.ts
  pnpm check:webkrnl-docs --workspace ../WebKrnl
  ```

- To read the docs of tsdocurator itself, run `pnpm self:docs`.
- [Conventions](docs/CONVENTIONS.md) has the rules for names, comments and prose.

## Release tsdocurator

A tag such as `v1.0.0` publishes the packages from GitHub Actions. To see the steps of a publish, run this on your computer. It publishes nothing:

```bash
pnpm release:publish --registry github --dry-run
```

The steps before the first release, and the source of each token, are in an internal document.
