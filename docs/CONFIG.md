# The config file

tsdocurator reads its options from one file at the root of the workspace. The options on the command line win over the file. This page lists the formats, the editor setup and every option that the build uses now.

## Formats

tsdocurator looks for these files in the root, in this order, and reads the first one it finds:

1. `tsdocurator.config.ts`, `tsdocurator.config.mts`, `tsdocurator.config.mjs` or `tsdocurator.config.js`
2. `tsdocurator.config.json`
3. `tsdocurator.config.yaml` or `tsdocurator.config.yml`

To use another file, give its path: `tsdocurator build --config configs/docs.yaml`.

A TypeScript config runs through the type stripping of Node.js. Use only syntax that Node.js can strip: no `enum` and no `namespace`.

Paths in the config are relative to the folder of the config file.

## Completion in VS Code

The JSON Schema of the config is in the CLI package: `@tsdocurator/cli/schema/config.schema.json`. It is made from the TypeScript types of the config, so it always matches the version that you installed.

- **JSON.** Add a `$schema` line. VS Code completes and checks every option with no extension:

  ```json
  {
    "$schema": "./node_modules/@tsdocurator/cli/schema/config.schema.json",
    "title": "Strata"
  }
  ```

- **YAML.** Install the Red Hat YAML extension, and add this comment at the top of the file:

  ```yaml
  # yaml-language-server: $schema=./node_modules/@tsdocurator/cli/schema/config.schema.json
  title: Strata
  ```

- **TypeScript and JavaScript.** Use `defineConfig`. Its types give completion and hover docs:

  ```ts
  import { defineConfig } from '@tsdocurator/cli';

  export default defineConfig({ title: 'Strata' });
  ```

tsdocurator checks every config against the schema. A key with a typo stops the build with its path, for example `/: must NOT have additional properties "titel"`.

## Options

| Option                  | Type                          | Default                                        | Does                                                                     |
| ----------------------- | ----------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------ |
| `title`                 | string                        | the name in the root `package.json`            | The title of the site.                                                   |
| `out`                   | path                          | `docs-out`                                     | The output folder of `tsdocurator build`.                                   |
| `version`               | string                        | the version of the packages                    | The version of the code, and its folder in the site (see [Versions](#versions)). |
| `versionPackage`        | package name                  | none                                           | The package whose version is the version of the site, for packages with their own versions. |
| `channel`               | name                          | none                                           | One folder, such as `canary`, that each build replaces.                  |
| `locales.source`        | locale                        | `en`                                           | The language of the code and the comments, and the first locale of the site. |
| `locales.targets`       | list of locales               | none                                           | The other languages of the site, such as `["fr", "ar"]`. Each gets its own pages. |
| `locales.catalogs`      | folder                        | `i18n`                                         | The folder of the translation catalogs, one `<locale>.json` for each target. |
| `footer`                | string                        | `Made with tsdocurator.`                          | The text of the footer.                                                  |
| `typescript`            | package name or path          | the TypeScript of each project                 | The TypeScript that reads the projects.                                  |
| `workers`               | number, 0 or more             | from the number of CPUs                        | The worker threads that read projects. 0 reads them in one thread.       |
| `workspace.roles`       | glob → role                   | none                                           | The role of the matching project folders: `library`, `application`, `tool` or `ignored`. |
| `workspace.configs`     | folder → path                 | none                                           | The tsconfig or jsconfig of a project whose config is not found.         |
| `resources.folders`     | list of folders               | `["docs"]`                                     | The folders of Markdown documents, relative to the workspace root.       |
| `resources.readme`      | boolean                       | `true`                                         | Adds the README of the root and of each project.                         |
| `resources.exclude`     | list of globs                 | none                                           | Markdown files to leave out, for example `docs/drafts/**`.               |
| `examples.exclude`      | list of globs                 | none                                           | Example files to leave out (`EXAMPLES.md`, `*.example.md`), for example `packages/lab/**`. |
| `examples`              | `false`                       | on                                             | `false` shows no example files.                                          |
| `playground.server`     | web address                   | none                                           | The runner server that runs the examples (see [The playground](#the-playground)). |
| `playground.sandbox`    | web address                   | none                                           | The page on another origin that runs `web` examples with storage (see [Storage for web examples](#storage-for-web-examples)). |
| `playground.runtimes`   | list of runtimes              | `["node", "web"]`                              | The runtimes that a reader can choose. The first one is selected.         |
| `playground.environments` | list of `{ manifest, files? }` | none                                       | The packages of the examples: a `package.json`, and globs of the example files that use it. |
| `theme.fonts`           | object, or `false`            | Google Fonts                                   | `stylesheet` (a URL, or `false`), and the `heading`, `body` and `code` font families. `false` removes the font link. |
| `theme.tokens`          | `base`, `dark`, `contrast`, `darkContrast` | none                              | Token values over the default theme, for example `{ "base": { "color.primary": "#7a3db8" } }`. |
| `theme.accents`         | name → `{ label, light, dark }` | six accents                                  | The accents that a reader can pick. Check their contrast (4.5:1 on the panels). |
| `theme.icons`           | folder                        | `@jetbrains/icons`                             | A folder with one `<name>.svg` for every icon name. Replaces all icons.  |
| `theme.iconOverrides`   | icon name → SVG file          | none                                           | Replaces single icons.                                                   |
| `theme.css`             | CSS file                      | none                                           | CSS after the theme. Its rules win over the theme.                       |
| `visibility`            | `public` or `all`             | `all`                                          | `public`: only what a user can import from the entry points, with no `@internal` symbol. `all`: also what only the package itself uses. |
| `site.logo`             | image, or `{ file, dark?, title? }` | the first letter of the title            | The logo in the header (see [Logo and favicon](#logo-and-favicon)).       |
| `site.favicon`          | image, or `{ file, dark? }`   | none                                           | The icon in the tabs of a browser.                                       |
| `site.source`           | web address with `{file}`     | none                                           | Links each symbol and member to its line in your repository (see [Links to the source](#links-to-the-source)). |
| `site.header.links`     | list of `{ label, href, description?, icon? }` | none                          | The links of the header, such as a store or a blog.                      |
| `site.social`           | `{ repository?, chat?, video?, feed? }` | none                                 | The floating pill of social links.                                       |
| `site.news`             | `{ feed, count? }`            | none                                           | The news feed: a web address or a file in JSON, Markdown with front matter, or an HTML fragment. A web address is read again in the browser. |
| `landing`               | path, object or `false`       | the README of the root                         | The first page of the site (see [Landing page and sign-in](#landing-page-and-sign-in)). `false` shows only the title and the packages. |
| `signIn`                | object                        | none, and every page is public                 | The protected files, and how a reader signs in (see [Protected pages](#protected-pages)). |
| `releases`              | object                        | see [Past releases](#past-releases)            | Where `tsdocurator releases` finds the past releases, and the ones whose docs it builds. |

## Example

```yaml
# yaml-language-server: $schema=./node_modules/@tsdocurator/cli/schema/config.schema.json
title: Strata
footer: © 2026 Strata · MIT licence
workspace:
  roles:
    'examples/*': ignored
theme:
  tokens:
    base:
      color.primary: '#7a3db8'
site:
  header:
    links:
      - label: Store
        href: https://example.com/store
        description: Licenses and support plans
  social:
    repository: https://github.com/example/strata
  news:
    feed: https://example.com/news.json
    count: 3
```

## Resources

The site has a page for each README and for each Markdown file of the resource folders, and for every Markdown file that they link to. The **Docs** link of the header opens the list of all.

- Front matter can set the `title` and the `type`, the layout of the page: `document`, `architecture`, `plan`, `roadmap`, `milestones`, `conventions`, `tutorial`, `changelog` or `guide`. With no `type`, the file name decides: `CHANGELOG.md` is a changelog, `MILESTONES.md` shows the status of each milestone.
- Links between documents, with their anchors, work as on GitHub. Images and other linked files are copied to the site. A link to a source file goes to the page of its module.
- `{@link Queue}`, `{@linkcode Queue#peek}` and `{@link @strata/core!Queue | the queue}` link to the pages of symbols.
- `tsdocurator lint` reports links to missing files, to files out of the workspace, and to files that can hold secrets, such as `.env` or a key. The site never copies such a file. This rule includes `.env.example` (owner decision, 2026-12-26).

## Languages

A site has one source locale and any number of target locales. Each locale gets its own pages under `<version>/<locale>/`, and the root page sends a reader to the first locale that matches the language of their browser.

1. Set the locales in the config:

   ```json
   { "locales": { "source": "en", "targets": ["fr", "ar"] } }
   ```

2. Write the catalogs. The command writes `i18n/fr.json` and `i18n/ar.json`, with one entry for each part of each doc comment, each document and each example that the site shows:

   ```bash
   tsdocurator i18n extract
   ```

3. Fill in the `text` of the entries, and build.

An entry looks like this:

```json
"sym:@strata/core:Queue#summary": { "source": "A queue.", "hash": "3f2a9c01d4e7", "text": "Une file." }
```

- The keys are stable: `sym:<symbol>#summary`, `#description`, `#param:<name>`, `#returns`, `#throws.<n>`, `#remarks`, `#deprecated`, `#note.<n>` and `#template:<name>`. An overload adds `(<n>)` after the symbol. A module uses `mod:<module>`.
- The `text` is doc-comment text, not ICU. Keep the `{@link}` tags: a link in the translation goes to the same place as the source link with the same target.
- Run `tsdocurator i18n extract` again after a change to the code. A new part gets an empty entry. A part whose source changed gets the new source and `"stale": true`: check the translation, then remove the mark. A part that the site no longer has stays in the file, and the command lists it as obsolete.
- A part with no translation, or a stale one, shows the source text with a "Not translated" note.
- The UI text of tsdocurator comes in English, French and Arabic. To change a UI message, or to add a language that tsdocurator does not have, put ICU messages in the `ui` section of the catalog, for example `"ui": { "nav.tree": "Arborescence" }`. The keys are in `node_modules/@tsdocurator/site/i18n/en.json`.
- Right-to-left locales (Arabic, Hebrew, Persian, Urdu) get `dir="rtl"`. Code and names stay left to right. The site loads a Noto font for Arabic, Hebrew, CJK, Thai, Devanagari and Cyrillic text.

### Documents and examples

A document has two ways to be translated:

- **The whole file.** Write `docs/GUIDE.fr.md` or `docs/fr/GUIDE.md` beside `docs/GUIDE.md`. The same works for a README: `README.fr.md`. Keep the same headings, so that links to the sections work.

  To know when the source changes, put its hash in the front matter of the translation, in quotes. `tsdocurator i18n extract` prints the value:

  ```yaml
  ---
  title: Bien démarrer
  sourceHash: '675f50dc27ed'
  ---
  ```

  When the source changes, `tsdocurator lint` warns, and the page shows a notice with a link to the source. Check the translation, then set the new hash.

- **Part by part, in the catalog.** Each heading, paragraph, list item and table cell of a document with no translated file is an entry. The titles and the texts of the examples are entries too:

  ```json
  "res:docs/GUIDE.md#9c41d0b7e2aa": { "source": "Run `pnpm install`.", "hash": "9c41d0b7e2aa", "text": "Exécutez `pnpm install`." }
  ```

  The `text` is Markdown for one line of text: emphasis, code, links and `{@link}` tags work, and headings and lists do not. HTML shows as text, except elements such as `<kbd>` and `<br>` with no attributes. When a part changes a little, `i18n extract` keeps its translation as stale.

Code is never translated.

## The playground

With a runner server, a reader can edit and run the examples. With no `playground` in the config, the examples are source code with no Run button, and the site has no code for it.

```yaml
playground:
  server: wss://run.example.com
  runtimes: [node, web]
  environments:
    - manifest: docs/examples.package.json
      files: ['packages/ui/**']
```

- `server` is the address of a server for the [Runner Protocol](../packages/runner-protocol/README.md). Use `wss:` or `https:`. A page on https cannot use `ws:` or `http:`, except for a server on the computer of the reader, such as `ws://127.0.0.1:4280`. The address is public: do not put a token in it.
- `runtimes` are the runtimes that a reader can choose, the first one selected. Default: `node` and `web`. An example with the runtime `browser` gets only `web`, and an example with the runtime `none` gets no Run button.
- `environments` give the packages of the examples. The first one that matches an example file is used. The site has a copy of each `package.json`, so each reader can see it. A file with no environment uses the packages of the server.

The page connects only when the reader selects Run.

To try it, start the [reference server](../packages/runner/README.md) in your workspace and build the docs with `server: ws://127.0.0.1:4280`:

```bash
tsdocurator-runner --workspace .
```

### Storage for web examples

A `web` example runs in a sandbox of the page. This sandbox has no `localStorage`, no IndexedDB, no cookies, no Web Locks, no file system and no `history.pushState`. The page tells the reader when an example needs one of them.

To run these examples too, give the address of a **sandbox page** on another origin:

```yaml
playground:
  server: wss://run.example.com
  sandbox: https://docs-sandbox.example.net/
```

- **For the reference server** on the computer of the reader, use `http://sandbox.localhost:4280/`. The server gives the page, and you have nothing more to do. Chrome, Edge and Firefox know this name. Safari on a macOS before version 26 needs the line `127.0.0.1 sandbox.localhost` in `/etc/hosts`.
- **For every other address,** `tsdocurator build` writes the page to `<out>-sandbox/index.html`, for example `docs-out-sandbox/index.html`. Put this file at the address. The page works only on the origin in the config, so build again when the address changes.

Obey these rules for the origin:

1. **Use a domain that has nothing else on it:** no sign-in, no other page and no cookies. Every reader can run any code there.
2. **Do not put the page on the origin of the docs.** The examples do not run there, and the page shows a message.
3. **Use another site, not a subdomain of the docs,** when you can. A subdomain gets the cookies of its parent domain, and an endless loop in an example can stop the page of the docs.
4. If your host can send headers, send `Content-Security-Policy: frame-ancestors https://docs.example.com`. Other sites then cannot use your sandbox page.

The storage is empty at the start of each run. One example at a time can use it.

## Versions

Each build writes one version to a folder of its own, and keeps the versions that are already in the output folder. The version picker of every page then lists them all, also on the pages of the old versions.

```bash
tsdocurator build                    # the version of the packages, for example docs-out/1.4.0/
tsdocurator build --version-name 2.0.0
tsdocurator build --channel canary   # docs-out/canary/, replaced by each build
```

- The version is the one that the **published packages** share. The root `package.json` of a monorepo is private, so its version does not count. When the packages have more than one version, the site is `current`, and the build asks you to name one. Use `versionPackage`, `version` or `--version-name`.
- Use a **channel** for builds that come often, such as `canary`, `next` or `main`. The label shows the version of the code too: `canary (2.1.0-dev)`.
- `latest` is the release with the highest version. The address `latest/en/…` always goes to it, so use that address for links from your README.
- A page that moved or that is gone redirects to the nearest page, and says so.
- To remove a version, delete its folder and build again. The list has the folders that are there.
- A version name can have letters, numbers and `. - _ +`. The names `latest`, `index.html`, `versions.…` and `releases.…` are for the site.

### Keep the old versions in CI

A CI job starts with an empty folder, so it must get the published site first. This example keeps the site in the branch `gh-pages` of GitHub:

```yaml
concurrency: docs # one build of the site at a time
steps:
  - uses: actions/checkout@v4
  - uses: actions/checkout@v4
    with: { ref: gh-pages, path: docs-out }
  # Install your packages here.
  - run: pnpm tsdocurator build --out docs-out
  # Commit docs-out and push it to gh-pages here.
```

The first time, make the branch with two empty files: `.tsdocurator-output`, which lets tsdocurator write to a folder that is not empty, and `.nojekyll`, which stops GitHub Pages from leaving out names that start with `_`.

- **One build at a time.** Two builds that publish at the same time can lose a version from the list. The next build puts it back, because each folder describes itself.
- **Publish all files together.** When your host copies file by file, copy `versions.json` last.
- **Cache.** Scripts, styles and data have the hash of the build in their address (`?v=…`), so a host can cache them for a long time. Give the HTML files, `versions.json` and `versions.js` a short time, for example `Cache-Control: max-age=60`.
- **Size.** Each version is a complete copy. The option `releases.limit` sets the most past releases to have docs for. A site from GitHub Pages can have at most 1 GB. WebKrnl needs about 110 MB for each version, so nine versions are the limit there.

## Past releases

A project that starts to use tsdocurator has releases already. `tsdocurator releases` finds them, and builds their docs one time each.

```bash
tsdocurator releases                     # the list. It writes nothing.
tsdocurator releases build               # builds the docs that the site does not have
tsdocurator releases build 1.0.0 1.1.0   # builds these releases, whatever the options say
```

Run it in the root of the workspace, or name the root with `--root`. The list looks like this:

```text
VERSION     DATE        COMMIT   NPM         DOCS
2.0.0       2026-05-10  8f562ef  latest      to build
1.1.0       2026-04-10  f502ac2  deprecated  yes
1.0.0       2026-02-10  -        yes         no commit [1]

[1] No tag has this version, and npm does not name its commit. Add a tag, or name the commit in "releases.list".
```

**Where the releases come from:** the config, the git tags, the npm registry and the GitHub releases. Docs come from source code, so a release needs a **commit**. A tag gives it. For a release with no tag, name the commit in the config.

```yaml
releases:
  tags: ['v{version}']
  range: '>=1.0.0'
  list:
    - version: 0.9.0
      ref: 4f1c2ab
```

| Option                 | Default                                              | Does                                                                   |
| ---------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------- |
| `releases.list`        | none                                                 | Releases to build always: `version`, `ref` (a tag, a branch or a hash) and `date`. |
| `releases.tags`        | `v{version}`, `{version}`, `{name}@{version}`        | The forms of a release tag. `{name}` is the name of a package.         |
| `releases.registry`    | `publishConfig.registry` of each package, else npm   | The npm registry, or `false` to not ask it.                            |
| `releases.github`      | `repository` in the root `package.json`, else the remote `origin` | The GitHub repository, such as `owner/name`, or `false`.  |
| `releases.newestOf`    | `minor`                                              | Builds the newest release of each `major`, `minor` or `patch` version. |
| `releases.prereleases` | `false`                                              | Builds prereleases too, such as `2.0.0-rc.1`.                          |
| `releases.range`       | every version                                        | Comparisons that must all be true, such as `>=1.2.0 <3.0.0`.           |
| `releases.exclude`     | none                                                 | Versions to never build.                                               |
| `releases.limit`       | no limit                                             | The most releases to have docs for, the newest first.                  |
| `releases.env`         | none                                                 | The names of environment variables that the install of a release gets. |

**How a release is built:**

1. tsdocurator makes a git worktree of the commit in a temporary folder. Your working tree does not change.
2. It installs the packages from the lockfile of the commit with pnpm, npm, Yarn or Bun. **No install script runs.** A commit with no lockfile has no install.
3. It runs `tsdocurator build` on that folder, with your config of today, and adds the version to the site.

A release that cannot be built is reported, and the next one still builds. The exit code is then 1. A release that needs a build step for its types cannot be documented.

- **Secrets.** The install and the build get only plain variables, such as `PATH` and `HOME`. A token in the environment does not go to them. When an old release needs one for a private registry, name the variable in `releases.env`. Then the install gets it, and the build does not.
- **The page of the releases.** `releases build` writes `releases.json` and the page `releases.html`: the date, the npm tags, the deprecation and the GitHub notes of each release. The page has a link from the list of all versions. HTML in the notes shows as text, and the page loads no image.
- **GitHub without a token** answers 60 requests in an hour for one address. Set `GITHUB_TOKEN` to get more. tsdocurator sends it only to GitHub.
- **A registry that needs a token**, such as GitHub Packages, does not answer tsdocurator. When the packages are on npm too, set `registry: https://registry.npmjs.org`. WebKrnl needs this line.
- **Canaries.** A GitHub release whose tag is not a version is in the list, and it has no docs by default. Use a [channel](#versions) for canaries.

In CI, get the full history, because the default checkout has one commit and no tags:

```yaml
- uses: actions/checkout@v4
  with: { fetch-depth: 0 }
- run: pnpm tsdocurator releases build --out docs-out
  env: { GITHUB_TOKEN: '${{ github.token }}' }
- run: pnpm tsdocurator build --out docs-out
```

A second run builds only the releases that are new, so the command can stay in the job.

## Code colors

Write the language after the three backticks of a code fence, such as `ts`, `tsx`, `vue`, `json`, `yaml`, `bash` or `diff`. The build then colors the code. [The languages of Shiki](https://shiki.style/languages) has every name. Code with no language, or with one that Shiki does not have, stays plain.

`theme.tokens` changes the colors:

| Token           | Colors                                                       |
| --------------- | ------------------------------------------------------------ |
| `code.keyword`  | `const`, `class`, `true`, a tag of HTML                      |
| `code.control`  | `import`, `return`, `if`                                     |
| `code.type`     | A type                                                       |
| `code.function` | A function, and a command of a shell                         |
| `code.variable` | A variable, a key of JSON, an attribute                      |
| `code.string`   | A string, and a removed line of a `diff`                     |
| `code.number`   | A number, and an added line of a `diff`                      |
| `code.comment`  | A comment                                                    |

`color.code-bg` is the color of the block, and `color.code-text` is the color of all other text in it. A new color needs a contrast of 4.5:1 on the block, in all four themes.

## Logo and favicon

```yaml
site:
  logo:
    file: brand/logo.svg
    dark: brand/logo-dark.svg
    title: false
  favicon:
    file: brand/icon.svg
    dark: brand/icon-dark.svg
```

- **The files** can be SVG, PNG, ICO, WebP, AVIF, GIF or JPEG, and their paths start at the folder of the config. Another type of file is an error, so a wrong path never puts a file such as `.env` on the site.
- **`dark`** is not necessary. The dark logo shows with the dark themes of the site, also when the reader changes the theme. The dark favicon shows when the system has dark colors, because it is on the tab of the browser and not on the page.
- **The best favicon needs no dark image:** a letter or a sign on its own solid shape is easy to see on each tab. A browser can also have a theme of its own, which a page cannot always know.
- **`title: false`** hides the title beside a logo that has the name in it. Screen readers still get the title.
- **The size** of a logo is 32 px high, and 28 px on a phone. A wide logo gets smaller, so give the file a `viewBox`, or a width and a height.
- **Each version has its own copy.** An old version keeps its logo until you build it again. The pages with all versions use the logo of the newest one.
- **The images are public,** also for a site with sign-in, because every page has the header.
- **A README can have the logo as its title,** for example `# <img src="brand/logo.svg" alt="Strata">`. The page shows the `alt` text as the title, because the header has the logo already.

## Links to the source

```yaml
site:
  source: https://github.com/owner/name/blob/{commit}/{file}#L{line}
```

- `{file}` is the path from the workspace root. When the workspace is in a folder of the repository, write that folder before it.
- `{commit}` is the commit of the build, so the line stays correct after later changes. The docs of a past release get the commit of that release. A commit that is not in the remote repository gives a page that is not there, so push before you publish.
- Any host works: `https://gitlab.com/owner/name/-/blob/{commit}/{file}#L{line}`.

## Landing page and sign-in

### The landing page

The first page of each version and language shows the README of the root, and then a table of the packages. To show another file, name it:

```yaml
landing: docs/landing.md
```

| Option             | Default                           | Does                                                                                     |
| ------------------ | --------------------------------- | ---------------------------------------------------------------------------------------- |
| `landing.file`     | the README of the root            | A Markdown file or an HTML file, relative to the config file. `landing: <file>` is the short form. |
| `landing.layout`   | `wide` for HTML, else `page`      | `wide` gives the page the whole width. `page` puts it between the sidebar and the rail.  |
| `landing.packages` | `true`                            | Shows the table of the packages under the page.                                          |

- **An HTML file is a part of a page,** with no `<html>` and no `<head>`. tsdocurator puts it in the page as it is, so it can have scripts. Use only a file that you trust. Put its styles in `theme.css`.
- Links and images work as in a document: `href="GUIDE.md"` goes to the page of the guide, `src="images/logo.svg"` is copied, and `{@link PriorityQueue}` goes to the symbol.
- `docs/landing.fr.html` beside `docs/landing.html` is the text for French.

### Protected pages

A static host gives every file to every reader, so a sign-in alone protects nothing. With `signIn`, the build writes two folders:

| Folder                | Has                                                                        | Goes to                               |
| --------------------- | -------------------------------------------------------------------------- | ------------------------------------- |
| `docs-out/`           | The public site. The page of a protected file only asks for a sign-in.     | Your static host, as before           |
| `docs-out-protected/` | The complete version of each page that shows something protected.           | A content server, which checks a token |

The website of tsdocurator works like this on Cloudflare, with a sign-in through GitHub: [`tools/docs-site`](../tools/docs-site/README.md).

For a framework project (`--app docs-app`), the public part goes into the project, and the protected folder is `docs-app-protected/`. It is beside the project, so a copy of the project does not have it.

```yaml
signIn:
  protect:
    - packages/billing/**
    - docs/internal/**
  handlers: docs/sign-in.js
  content: https://docs-content.example.com/
  form: password
```

| Option            | Default                          | Does                                                                                                       |
| ----------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `signIn.protect`  | required                         | Globs of source files and documents, relative to the workspace root. `**` protects the whole site.         |
| `signIn.handlers` | required                         | An ES module with your side of the sign-in.                                                                |
| `signIn.content`  | required                         | The address of the content server, or a path on the server of the site, such as `/protected/`.             |
| `signIn.form`     | `none`                           | `password` shows a dialog for a name and a password. `none` calls the handlers, for the sign-in page of an identity server. |
| `signIn.out`      | the output folder or the project, and `-protected` | The folder of the protected pages. It cannot be in the output folder or in the framework project. A static site and a framework project cannot share it. |

**What is protected.** A glob that matches `package.json` of a project, such as `packages/billing/**`, protects all of the project. A glob for a source file protects its symbols. The public search, the sidebars, the hover cards, the indexes, the tree and the "Use" pages do not have the protected parts. A signed-in reader gets the complete ones.

**The handlers** are the handlers of `createAuth` of `@webkrnl/security`. They run in the browser, so they hold no secret. The module must be one file, with no imports:

```js
const identity = 'https://id.example.com/';

const ask = async (path, body) => {
  const response = await fetch(identity + path, {
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify(body ?? {}),
  });
  return response.ok ? response.json() : null;
};

const session = async (path, body) => {
  const result = await ask(path, body);
  if (result === null) {
    throw new Error('The identity server refused the request.');
  }
  // { user: { id, name, picture, roles, permissions, level }, accessToken, refreshToken, accessExpiresAt }
  return result;
};

export const handlers = {
  login: (credentials) => session('login', credentials),
  refresh: () => session('session'),
  restore: () => ask('session'),
  logout: () => ask('logout'),
};
```

- `login` gets `{ username, password }` from the dialog. With `form: none` it gets nothing, and it can send the reader to another page.
- `restore` gives the session back on the next page, or `null` for a reader with no session. The tokens stay in the memory of one page, and never go to storage. So keep the session in an `HttpOnly` cookie of your identity server. Without `restore`, a reader must sign in on each page.
- `user.picture` is optional: the address of a picture of the reader, for the header. It starts with `https:`, or it is on the origin of the site. The browser gets the picture from that address, and does not tell its server which page is open. With no picture, or with one that does not load, the header has an icon.
- A token that ends is renewed one time with `refresh`. Then the reader must sign in again.

**The content server.** For Node.js, use [`@tsdocurator/protected`](../packages/protected/README.md). It also has the rules for a server in another language, and a check for them. The content server must allow the origin of the site (CORS), or be on the same origin.

**What stays public.** Check this list before you protect something secret:

- **The addresses of the protected pages.** An address has the names of the package, the module and the symbol, or the path of the document.
- **Public code that uses protected code.** A signature shows the names of its types, and a comment shows its text. A link to a protected page goes to the page that asks for a sign-in.
- **A version that you built before.** The option does not change the folders of older versions. Build them again, or remove them.
- **The notes of your releases** on `releases.html`, unless you protect `**`.

After a build, look for a few secret words in the public folder:

```bash
grep -rl "a secret word" docs-out
```

The protected pages do not work from the disk, because the sign-in needs a web server.
