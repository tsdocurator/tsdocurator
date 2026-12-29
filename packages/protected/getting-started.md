# Get started with @tsdocurator/protected

> This guide works in a clone of the repository. To make the clone ready, see [Prepare the repository](../../howto.md#prepare-the-repository). For your own project, install `@tsdocurator/protected`.

In this guide you start a content server for a small folder, and ask it for a page with and without a token.

## Write a script

Save this file as `packages/protected/start.ts`. Git ignores it.

```ts file=start.ts
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { checkContentServer, protectedContent } from '@tsdocurator/protected';

// A build with "signIn" writes this folder. Here it has one page.
const folder = mkdtempSync(join(tmpdir(), 'protected-'));
writeFileSync(join(folder, 'plan.html'), '<h1>The plan</h1>');

// Your identity server gives the tokens. Here there is one, and it is for Ada.
const readers = new Map([['a-token', 'Ada']]);
const server = createServer(
  protectedContent({ folder, verify: (token) => readers.get(token) ?? null }),
);

server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address() as { port: number };
  const url = `http://127.0.0.1:${port}/`;

  const closed = await fetch(`${url}plan.html`);
  console.log(closed.status, (await closed.text()).trim());

  const open = await fetch(`${url}plan.html`, { headers: { authorization: 'Bearer a-token' } });
  console.log(open.status, await open.text());

  const checks = await checkContentServer({ url, path: 'plan.html', token: 'a-token' });
  console.log('rules not kept:', checks.filter((check) => !check.ok).length);

  server.close();
  rmSync(folder, { recursive: true });
});
```

## Run it

```bash
cd packages/protected
node start.ts
```

```text output
401 Sign in to read this file.
200 <h1>The plan</h1>
rules not kept: 0
```

## What happened

- `protectedContent` made a request handler for the folder. It works with `http.createServer`, Express and Connect.
- The first request had no token, so the server refused it. It did not say if the file exists.
- `verify` found the reader of the second request, so the server gave the page.
- `checkContentServer` sent requests to the server, and checked each rule of the contract.

## Next steps

- To protect pages of your docs, see [Protect pages with a sign-in](../../howto.md#protect-pages-with-a-sign-in).
- For the options and the rules, see the [README](README.md).
