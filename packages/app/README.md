# @tsdocurator/app

> **Status: milestone M11.3.** Vanilla, Vue, React and Svelte on Vite, Astro, and Angular.

This package makes a framework project: a single-page app that shows the same docs as the static site, and that you can change. It has the templates, and the client that each template uses.

Most people use it through the command. See [Get started](getting-started.md).

## The templates

| `framework` | Builds with | The parts of a page are in | The documents                     |
| ----------- | ----------- | -------------------------- | --------------------------------- |
| `vanilla`   | Vite        | `src/page.ts`              | `index.html`                      |
| `vue`       | Vite        | `src/App.vue`              | `index.html`                      |
| `react`     | Vite        | `src/App.tsx`              | `index.html`                      |
| `svelte`    | Vite        | `src/App.svelte`           | `index.html`                      |
| `astro`     | Astro       | `src/layouts/Docs.astro`   | One for each page, and `404.html` |
| `angular`   | Angular CLI | `src/app/app.html`         | `index.html`                      |

Vue, Svelte, Astro and Angular use TypeScript 6, because their type checks do not work with TypeScript 7 yet. React and `vanilla` use TypeScript 7.

A template comes from two or three folders of `templates/`: `shared`, then `vite` for the projects on Vite, then the folder of the framework. The last folder that has a file wins.

## Who owns which file

`createApp` writes the project once. After that, the project is yours. A build writes only the _generated zone_:

| Path                         | Owner       | A build                                                                                        |
| ---------------------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| `src/tsdocurator/generated/` | tsdocurator | Writes it again. When you changed a file there, the build stops, names it, and writes nothing. |
| `public/tsdocurator-data/`   | tsdocurator | Writes it again, as in the output folder of a static site. The other versions stay.            |
| `.tsdocurator/app.json`      | tsdocurator | Reads it. It marks the folder, and keeps the first copy of the template for `upgradeApp`.      |
| All other files              | you         | Does not touch them.                                                                           |

`manifest.json` in the first folder has the hash of each file. That is how a build finds a change.

tsdocurator does not document a framework project. It leaves out each folder with `.tsdocurator/app.json`.

## Functions

| Export                       | Does                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| `createApp(options)`         | Writes a new project from a template. The folder must be empty, or not there.            |
| `upgradeApp(app)`            | Brings the changes of a newer template into a project. Returns what it did to each file. |
| `hasNewTemplate(app)`        | Tells if the template changed since `createApp` or the last `upgradeApp`.                |
| `checkZone(app)`             | Throws `EditedZoneError` when you changed a generated file. It writes nothing.           |
| `writeZone(site, options)`   | Writes the generated zone. `site` comes from `generateSite` with `output: 'records'`.    |
| `FRAMEWORKS`                 | The frameworks that have a template.                                                     |
| `EditedZoneError`            | The error for a changed file. `files` has the paths.                                     |
| `CODE_FOLDER`, `DATA_FOLDER` | The two folders of the generated zone.                                                   |

## Update a project

`upgradeApp` compares the first copy of each file, your file and the template of today:

| State      | Your file                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------ |
| `updated`  | You did not change it, so it is the new file of the template.                                                |
| `merged`   | It has your changes and the new ones.                                                                        |
| `added`    | It is new in the template.                                                                                   |
| `removed`  | The template has it no more, and you did not change it.                                                      |
| `kept`     | It stays as it is. A note says why.                                                                          |
| `conflict` | You and the template changed the same place. A text file has the marks of git. A JSON file keeps your value. |

## The client

`src/tsdocurator/generated/client.js` has no framework in it. Each template is a thin layer over it:

```text
  a click --> docs.navigate --> <path>.json --> docs.subscribe --> the framework shows the parts
                                                                          |
              the search, the menus and the cards start <-- docs.mounted <+
```

| Member                    | Does                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| `docs.start()`            | Takes over the links, and shows the page of the address.                                 |
| `docs.getPage()`          | Returns the page: `header`, `sidebar`, `main`, `rail` and the other parts.               |
| `docs.subscribe(changed)` | Calls a function for each new page. Returns a function that stops the calls.             |
| `docs.mounted()`          | Starts the search, the menus and the cards. Call it after the parts are in the document. |
| `docs.navigate(address)`  | Opens a page, as a click on its link does.                                               |

`routes.js` has the versions and the paths of their pages, for a prerender or a sitemap of your own.

## Routing

An app has the same addresses as the static site, so a link works in both. `data-routing` in the document picks one of two forms:

| `data-routing`      | Address of a page      | The server                                          |
| ------------------- | ---------------------- | --------------------------------------------------- |
| `history` (default) | `/1.0.0/en/tree.html`  | Must send `index.html` for an address with no file. |
| `query`             | `/?1.0.0/en/tree.html` | Needs no rule. GitHub Pages works.                  |

There is no form with `#`, because the docs use `#` for the sections of a page.

An Astro project has a document for each page, so it needs no rule and no `query`.

## Limits

- **JavaScript is required.** The static site also works without it.
- Another version or language loads the document again, and a log-out does too.
