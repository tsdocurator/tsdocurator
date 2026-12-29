# Get started with @tsdocurator/app

> This guide works in a clone of the repository. To make the clone ready, see [Prepare the repository](../../howto.md#prepare-the-repository). For your own project, install `@tsdocurator/app`.

In this guide you make a Vue project that shows the docs of your code. Then you change a part of it.

## Make the project

Run this command in the root of the repository. Give the path of your code:

```bash
pnpm tsdocurator create-app ../my-project --framework vue --app ../my-project/docs-app
```

`--framework` can be `vue`, `react`, `svelte`, `astro`, `angular` or `vanilla`. `vanilla` is TypeScript with no framework. The `README.md` of each project names the file with the parts of a page.

## Start it

```bash
cd ../my-project/docs-app
npm install
npm run dev
```

Open the address that Vite shows. You see the same docs as on the static site.

## Change a part

`src/App.vue` has the parts of a page. Each part is a string of HTML. Find the `main` element, and put a line of your own over the content:

```vue
<main id="main" class="tdc-main" tabindex="-1">
  <p>These are the docs of our team.</p>
  <div class="tdc-part" v-html="page.main"></div>
</main>
```

`tdc-part` is a wrapper that changes nothing in the layout. You can also remove a part, such as the `aside` element.

Vite shows the change at once.

## Read the code again

After a change of your code, write the docs again. This changes only the generated zone, so your line stays:

```bash
pnpm tsdocurator build ../my-project --app ../my-project/docs-app
```

In the project, `npm run docs` does the same, when your workspace has the `tsdocurator` command.

## Get a newer template

A new version of tsdocurator can have a better template. This command brings its changes, and keeps your line:

```bash
pnpm tsdocurator upgrade-app ../my-project --app ../my-project/docs-app
```

A line that starts with `conflict` names a file that you and the template changed at the same place. Open the file, and pick one.

## Use the package in a script

`createApp` writes the template, with no docs in it. Save this file as `packages/app/start.ts`. Git ignores it.

```ts file=start.ts
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createApp } from '@tsdocurator/app';

const root = mkdtempSync(join(tmpdir(), 'my-project-'));
const files = createApp({
  app: join(root, 'docs-app'),
  root,
  framework: 'vue',
  title: 'Queues',
});

console.log(files.join('\n'));
```

```bash
cd packages/app
node start.ts
```

```text output
.gitignore
README.md
index.html
package.json
src/App.vue
src/main.ts
src/style.css
src/use-docs.ts
tsconfig.json
vite.config.ts
```

## Next steps

- [`README.md`](README.md) says who owns which file, and has the functions of the client.
- To put the app on a server, read the `README.md` of your new project.
- Do you only want other colors or fonts? The static site can do that. See [Change the look](../../howto.md#change-the-look).
