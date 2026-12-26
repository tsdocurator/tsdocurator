# @tsdocurator/site

> **Status: milestone M11.1.**

This package makes the documentation site from the linked model. It is the default generator of tsdocurator, as the standard doclet is for Javadoc. The site is static: one HTML file for each page, which works from a web server and from the disk, and with no JavaScript.

To make your first site with it, see [Get started](getting-started.md).

## Make a site

```ts
import { resolve } from 'node:path';
import { generateSite, LATEST, readReleases, readVersions, writeSite } from '@tsdocurator/site';

const site = generateSite(model, {
  title: 'Strata',
  version: '1.4.0',
  versions: readVersions('docs-out'),
  releases: readReleases('docs-out'),
});

// The images of the documents: from a path in the workspace to a path in the site.
const copies = new Map([...site.copies].map(([path, source]) => [path, resolve('/repo', source)]));
writeSite(site.files, 'docs-out', { replace: [site.folder, LATEST], copies });
```

`generateSite` only returns files. `writeSite` writes the files that changed, and removes the old files of the folders in `replace`. It refuses a folder with files that tsdocurator did not make.

## What is in a site

| Path                             | Contents                                                            |
| -------------------------------- | ------------------------------------------------------------------- |
| `<version>/<locale>/`            | The pages of one version in one language                            |
| `<version>/assets/`              | The scripts, the styles and the icons of the version                |
| `<version>/data/`                | The search index, the navigation tree and the record of the version |
| `<version>/files/`               | The images and the other files of the documents                     |
| `latest/`                        | Redirects to the newest release                                     |
| `versions.json`, `versions.html` | The list of the versions, for the picker and for a reader           |
| `releases.json`, `releases.html` | The past releases, when `tsdocurator releases build` found them     |

Section 16 of [`ARCHITECTURE.md`](../../docs/ARCHITECTURE.md) has the rules between the versions.

## Other parts

- **Search:** `buildSearchIndex` and `packSearchIndex` make the index of one language.
- **Languages:** `extractCatalog` makes a translation catalog, and `createTranslator` reads it. The UI text is in `i18n/<locale>.json`.
- **Versions:** `readVersions`, `compareVersions` and `latestOf` read and sort the versions of a folder.
- **Past releases:** `readReleases` and `releasesJson` read and write what npm and GitHub know about each release. `refreshRoot` makes the root pages again with no new version.
- **Protected pages:** with the option `signIn`, the result has `protectedPart`: the files for a content server. Write them to another folder than the site. `publicModel` removes the protected parts from a model.
- **Framework projects:** with `output: 'records'`, each page is a JSON file with the parts of the page, and not an HTML document. [`@tsdocurator/app`](../app/README.md) writes these files into a project.
- **Server:** `serveSite` serves a folder on `127.0.0.1`, for a look at the result.

## Rules

- The text of a comment, a document, a catalog or a release note is data. Every generator escapes it (R-21).
- The site never copies a file that can hold secrets (R-06).
- The scripts in `assets/js/` have no build step. They use the modules of WebKrnl that `VENDORED_MODULES` lists.
