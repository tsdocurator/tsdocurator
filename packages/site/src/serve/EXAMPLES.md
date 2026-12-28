# Examples: the local server

`serveSite` is for reading on your own computer. Only this computer can open the address.

## Serve a folder and stop

<!-- example id="site/serve" runtime="none" -->

Port `0` picks a free port, which is useful in a test. A path outside the folder gets `404`.

```ts file=main.ts
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveSite } from '@tsdocurator/site';

const folder = await mkdtemp(join(tmpdir(), 'serve-'));
await writeFile(join(folder, 'index.html'), '<h1>Docs</h1>');
const { url, close } = await serveSite(folder, { port: 0 });
const page = await fetch(url);
console.log(page.status, page.headers.get('content-type'), await page.text());
const missing = await fetch(`${url}nothing.html`);
console.log(missing.status, (await missing.text()).trim());
await close();
```

```text output
200 text/html; charset=utf-8 <h1>Docs</h1>
404 Not found.
```
