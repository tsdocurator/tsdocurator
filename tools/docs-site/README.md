# The website of tsdocurator

The docs of tsdocurator on Cloudflare Workers. Everybody can read the docs. Only the readers in a list can read the internal documents, after a sign-in with GitHub.

```text
                      +-- /0.1.0/en/index.html   the public files. Cloudflare gives them, and no code runs.
  a browser --------->|
                      +-- /auth/...              src/site.ts: the sign-in with GitHub
                      +-- /protected/...         src/site.ts: checks the token
                                                   |
                                                   |  a service binding, inside Cloudflare
                                                   v
                                                 src/internal.ts: the internal files, with no address
```

This folder is not a package that you install. It is an example of the config option [`signIn`](../../docs/CONFIG.md), and it needed no change in tsdocurator.

## Files

| File                               | Does                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------- |
| `wrangler.jsonc`                   | The public Worker `tsdocurator`                                            |
| `wrangler.internal.jsonc`          | The private Worker `tsdocurator-internal`                                  |
| `src/site.ts`                      | The sign-in, and the check before each internal file                       |
| `src/session.ts`                   | The signed tokens                                                          |
| `src/internal.ts`                  | The code of the private Worker                                             |
| `sign-in.js`                       | The handlers of `signIn`. They run in the browser, so they hold no secret. |
| `_headers`                         | The security headers of the public files                                   |
| `../../tsdocurator.site.ts`        | The config of the build: the usual config, and `signIn`                    |
| `../../scripts/docs-site.ts`       | The check for leaks, the deploy, and the check of the live site            |
| `../../.github/workflows/docs.yml` | Does all of it for each release                                            |

## What protects the internal documents

- **They are not in the public files.** The build puts them in another folder. `pnpm site:prepare` looks for each long line of them in each public file, and stops the deploy when it finds one.
- **The private Worker has no address.** `workers_dev` and `preview_urls` are off, and it has no route. By a mistake in these settings, a request gets 404, because only the export `files` gives a file.
- **The token comes first.** A request with no valid token gets 401, also for a file that does not exist.
- **The cookie is not for scripts.** It is `HttpOnly`, and the key `SESSION_KEY` signs it. A page gets a token for 10 minutes, and keeps it in its memory.
- **The list has numbers.** The name of a GitHub account can go to another person, and its number cannot. An account that leaves the list loses the access at once.
- **GitHub gives no rights.** The OAuth app asks for no scope, so it can read only the public profile.

The names of the internal files are not a secret. A public page with the same name asks for the sign-in, and the search does not know its text.

## Limits of the free plan

| What                      | Limit            | This site                                                        |
| ------------------------- | ---------------- | ---------------------------------------------------------------- |
| Requests that run code    | 100,000 each day | Only the sign-in, the internal files, and the start of a folder  |
| Requests for public files | No limit         | All other requests                                               |
| Files of one Worker       | 20,000           | About 1,600 for one version, so the config keeps 8 past releases |
| Size of one file          | 25 MiB           | `pnpm site:prepare` checks it                                    |

## Try it on your computer

The build needs the clone of the private repository in `docs/internal/`. With no clone, the site has no internal documents.

```bash
pnpm site:build
pnpm site:prepare
```

Then start both Workers in this folder. The sign-in needs an OAuth app of GitHub with the callback `http://localhost:8787/auth/callback`. All other parts work without one:

```bash
pnpm exec wrangler dev -c wrangler.jsonc -c wrangler.internal.jsonc
```

The secrets for this go in the file `.dev.vars`, which Git ignores: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SESSION_KEY` and `READERS`. In another terminal:

```bash
pnpm site:live http://localhost:8787
```

The first setup on Cloudflare and GitHub is in [`docs/RELEASING.md`](../../docs/RELEASING.md#the-website).
