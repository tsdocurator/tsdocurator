# Examples: the documents of a workspace

`discoverResources` reads the README files, the resource folders and the files that they link to.

## Find the documents and their problems

<!-- example id="resources/discover" runtime="none" -->

A problem in a document is a diagnostic, not an error, so one call shows all of them. A file that can hold secrets never goes to the site.

```ts file=main.ts
import { discoverResources } from '@tsdocurator/resources';

const { resources, assets, diagnostics } = discoverResources('../../fixtures/pnpm-workspace', {
  folders: ['docs'],
});
for (const { path, type, origin } of resources) console.log(path, type, origin);
console.log(assets);
for (const { severity, code, file } of diagnostics) console.log(severity, code, file);
```

```text output
README.md document readme
docs/CHANGELOG.md changelog folder
docs/GUIDE.fr.md tutorial folder
docs/GUIDE.md tutorial folder
docs/ROADMAP.md roadmap folder
docs/notes/LINKS.md document folder
[ 'docs/images/logo.svg' ]
warning broken-link docs/notes/LINKS.md
error secret-file docs/notes/LINKS.md
warning outside-workspace docs/notes/LINKS.md
```

## Follow a link of a document

<!-- example id="resources/local-link" runtime="none" -->

A link to the web gives `undefined`. A link that leaves the workspace gives `..`.

```ts file=main.ts
import { isSecretFile, resolveLocalLink } from '@tsdocurator/resources';

console.log(resolveLocalLink('docs/GUIDE.md', '../README.md#install'));
console.log(resolveLocalLink('docs/GUIDE.md', 'https://example.com/'));
console.log(resolveLocalLink('docs/GUIDE.md', '../../other/file.md'));
console.log(isSecretFile('config/.env.example'), isSecretFile('docs/GUIDE.md'));
```

```text output
README.md
undefined
..
true false
```
