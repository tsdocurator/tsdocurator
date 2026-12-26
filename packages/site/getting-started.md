# Get started with @altjsdoc/site

> `altjsdoc` is a placeholder name. The packages are not published yet, so this guide works in a clone of the repository. To make the clone ready, see [Set up the repository](../../howto.md#set-up-the-repository).

In this guide you make a static site from a model, with your own script.

## Make a model

The site comes from the linked model. Write the model of a small workspace to a file. Run this command in the root of the repository:

```bash
pnpm altjsdoc json fixtures/npm-workspaces --typescript typescript --out packages/site/model.json
```

The model has one symbol. The second package of this workspace has a dependency that is not installed, so altjsdoc does not document it.

## Write a script

Save this file as `packages/site/start.ts`. Git ignores it.

```ts file=start.ts
import { readFileSync } from 'node:fs';

import { generateSite, writeSite } from '@altjsdoc/site';

const [, , modelFile = 'model.json', out = 'site'] = process.argv;
const model = JSON.parse(readFileSync(modelFile, 'utf8'));

const site = generateSite(model, { title: 'Greetings', version: '1.0.0' });
writeSite(site.files, out);

console.log([...site.files.keys()].filter((path) => path.includes('/api/')).join('\n'));
```

## Run it

```bash
cd packages/site
node start.ts model.json site
```

```text output
1.0.0/en/api/@fx-npm/a/index.html
1.0.0/en/api/@fx-npm/a/greet.html
latest/en/api/@fx-npm/a/greet.html
latest/en/api/@fx-npm/a/index.html
```

## What happened

- `generateSite` returns every file of the site, by its path. It writes nothing and reads no source code.
- `writeSite` writes the files. It writes only to a folder that is empty or that altjsdoc made, so it cannot delete your own files.
- The pages are in the folder of the version and the language. The files in `latest/` send a reader to the newest version.

## Next steps

- To see the site, run `pnpm altjsdoc serve packages/site/site` in the root of the repository. Then open the address that it shows.
- To keep the versions that the folder has already, give `versions: readVersions(out)` to `generateSite`.
- Most projects do not need this package. [`altjsdoc build`](../cli/getting-started.md) does all of these steps.
