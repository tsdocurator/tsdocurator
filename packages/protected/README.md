# @tsdocurator/protected

> **Status: milestone M10.3.**

This package is the reference content server of a site with sign-in. It gives a protected page only to a reader with a valid token.

To see it work with a small folder, follow [Get started](getting-started.md).

## Why a server

A static host gives every file to every reader. So a build with [`signIn`](../../docs/CONFIG.md#landing-page-and-sign-in) writes two folders:

| Folder                | Has                                                               | Goes to                        |
| --------------------- | ----------------------------------------------------------------- | ------------------------------ |
| `docs-out/`           | The public site. A protected page there only asks for a sign-in.  | Any static host                |
| `docs-out-protected/` | The complete version of each page that shows something protected. | This server, and no other host |

The script of the site gets a token from your identity server. It sends the token to this server, and shows the page that it gets.

## Use it

```ts
import { createServer } from 'node:http';
import { protectedContent } from '@tsdocurator/protected';

createServer(
  protectedContent({
    folder: 'docs-out-protected',
    origins: ['https://docs.example.com'],
    verify: async (token) => (await jwtVerify(token, keys, { audience: 'docs' })).payload,
  }),
).listen(4290);
```

In Express, give it a path of its own: `app.use('/protected', protectedContent({ ... }))`.

| Option    | Purpose                                                                                                                                              |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `folder`  | The protected folder that `tsdocurator build` wrote.                                                                                                 |
| `verify`  | Checks a token, and returns its reader. `null`, `undefined` or an error refuses the token. The package has no check of its own.                      |
| `allow`   | Tells if a reader can have a file, by its path. Default: every reader can have every file.                                                           |
| `origins` | The docs sites that can read the answers, such as `https://docs.example.com`. Not necessary for a server on the origin of the site. `*` is an error. |
| `prefix`  | The start of the paths of the server, such as `/protected/`. Do not set it for a path of Express.                                                    |
| `onError` | Gets each error of `verify` and `allow`, for your log.                                                                                               |

`verify` must check all of the token: the signature, the end time, the issuer and the audience. A library such as `jose` does this.

## The rules

[`openapi.json`](openapi.json) has the rules for a server in any language. The most important ones are:

- The server checks the token first. A reader without a token gets 401 for each path, so they do not learn which files exist.
- A refusal is an answer with a status, not a redirect to a sign-in page.
- No shared cache can keep a protected file.
- Only the origins of your docs sites can send a token from a browser.

To check a server of your own, ask it:

```ts
import { checkContentServer } from '@tsdocurator/protected';

const checks = await checkContentServer({
  url: 'https://docs-content.example.com/',
  path: '1.0.0/en/index.html',
  token: process.env.DOCS_TOKEN,
  origin: 'https://docs.example.com',
});
console.log(checks.filter((check) => !check.ok));
```

## What it does not do

- It has no accounts, no sign-in page and no sessions. Your identity server has them.
- It does not limit the number of requests. Put it behind a proxy that does.
- It does not encrypt. Use HTTPS in front of it.
