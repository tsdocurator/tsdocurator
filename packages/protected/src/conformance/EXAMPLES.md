# Examples: the check of a content server

The rules that a content server must keep, for a server in any language.

## Check your own server

<!-- example id="protected/conformance" runtime="none" -->

Write the server that you want, and let `checkContentServer` ask it. This server forgets one rule: it tells the reader nothing about the token that it needs.

```ts file=main.ts
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { checkContentServer } from '@tsdocurator/protected';

const server = createServer((request, response) => {
  const isReader = request.headers.authorization === 'Bearer secret';
  const status = !isReader ? 401 : request.url !== '/page.html' ? 404 : 200;
  const isWrite = request.method !== 'GET';
  response
    .writeHead(isWrite && isReader ? 405 : status, {
      'content-type': 'text/html',
      'cache-control': 'private',
      'x-content-type-options': 'nosniff',
    })
    .end(status === 200 ? '<h1>Hello</h1>' : 'Nothing here.');
});
await new Promise<void>((resolve) => server.listen(0, resolve));
const url = `http://localhost:${(server.address() as AddressInfo).port}/`;

const checks = await checkContentServer({ url, path: 'page.html', token: 'secret' });
console.log(`${checks.filter((check) => check.ok).length} of ${checks.length} rules`);
for (const { ok, rule, detail } of checks) if (!ok) console.log(`- ${rule} (${detail})`);

server.closeAllConnections();
server.close();
```

```text output
11 of 13 rules
- A reader with no token learns that the server needs a Bearer token. (WWW-Authenticate: none)
- A reader with a wrong token learns that the server needs a Bearer token. (WWW-Authenticate: none)
```
