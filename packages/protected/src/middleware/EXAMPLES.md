# Examples: the handler of protected files

A handler for `node:http` that gives the files of a folder only to a reader with a valid token.

## Give the files to signed-in readers only

<!-- example id="protected/middleware" runtime="none" -->

`verify` finds the reader of a token, for example with the public key of your identity provider. `allow` decides which files this reader can have.

```ts file=main.ts
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { protectedContent } from '@tsdocurator/protected';

const readers = new Map([['token-of-ada', { name: 'Ada' }]]);
const server = createServer(
  protectedContent({
    folder: '.',
    verify: (token) => readers.get(token),
    allow: (_reader, path) => path !== 'package.json',
  }),
);
await new Promise<void>((resolve) => server.listen(0, resolve));
const base = `http://localhost:${(server.address() as AddressInfo).port}/`;
const headers = { authorization: 'Bearer token-of-ada' };

console.log('no token:', (await fetch(`${base}openapi.json`)).status);
console.log('with a token:', (await fetch(`${base}openapi.json`, { headers })).status);
console.log('not for this reader:', (await fetch(`${base}package.json`, { headers })).status);
console.log('no such file:', (await fetch(`${base}nothing.json`, { headers })).status);

server.closeAllConnections();
server.close();
```

```text output
no token: 401
with a token: 200
not for this reader: 403
no such file: 404
```
