# Get started with @tsdocurator/site

> This guide works in a clone of the repository. To make the clone ready, see [Prepare the repository](../../howto.md#prepare-the-repository). For your own project, install `@tsdocurator/site`.

In this guide you make a static site from a model, with your own script.

## Make a model

The site comes from the linked model. Write the model of a small workspace to a file. Run this command in the root of the repository:

```bash
pnpm tsdocurator json fixtures/npm-workspaces --typescript typescript --out packages/site/model.json
```

The model has one symbol. The second package of this workspace has a dependency that is not installed, so tsdocurator does not document it.

## Write a script

Save this file as `packages/site/start.ts`. Git ignores it.

```ts file=start.ts
import { readFileSync } from 'node:fs';

import { generateSite, writeSite } from '@tsdocurator/site';

const [, , modelFile = 'model.json', out = 'site'] = process.argv;
const model = JSON.parse(readFileSync(modelFile, 'utf8'));

const site = generateSite(model, { title: 'Greetings', version: '1.0.0' });
writeSite(site.files, out, { copies: site.copies });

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

- `generateSite` returns every file of the site, by its path. `copies` names the files that are not text, such as the fonts. It writes nothing and reads no source code.
- `writeSite` writes the files. It writes only to a folder that is empty or that tsdocurator made, so it cannot delete your own files.
- The pages are in the folder of the version and the language. The files in `latest/` send a reader to the newest version.

## Next steps

- To see the site, run `pnpm tsdocurator serve packages/site/site` in the root of the repository. Then open the address that it shows.
- To keep the versions that the folder has already, give `versions: readVersions(out)` to `generateSite`.
- Most projects do not need this package. [`tsdocurator build`](../cli/getting-started.md) does all of these steps.
