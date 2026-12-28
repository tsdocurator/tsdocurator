# Releasing

How the packages go to GitHub Packages and to npm, how the docs go to the website, and who hears about it.

```text
 pnpm build --> packages/*/dist --> pnpm release:publish --+--> GitHub Packages   GITHUB_TOKEN of the workflow
                                                           +--> npm               trusted publishing, no token
```

```text
 git push origin v0.1.0
   --> release.yml   Check --> GitHub Packages, npm --> GitHub Release --> Docs (the website)
         --> notify.yml   the summary to Telegram, the details to Zulip
```

Nothing is published yet. The scripts are tested against a registry on the computer (`pnpm check:packages`), and not against the two real ones.

## The repository

The repository is [tsdocurator/tsdocurator](https://github.com/tsdocurator/tsdocurator), since 2026-12-26.

- **The organization has the name of the scope.** GitHub Packages takes `@tsdocurator/*` only from an owner with the name `tsdocurator`.
- **Every package has the address of the repository** in `repository`. GitHub Packages and npm compare it with the repository of the workflow, so change both together.
- **The owner checked the name** on 2026-12-28, in trademarks and in code.

## Before each publish

1. **Set the version** of all packages, and commit it. The packages have `0.1.0` now. The next one can be:

   ```bash
   pnpm version -r 0.2.0 --filter "@tsdocurator/*"
   ```

   The root keeps its own version, because it is private. A docs site gets its version from the packages.
2. **Check the packages** as a user gets them:

   ```bash
   pnpm check:packages
   ```

The license is ISC, as in WebKrnl. It is in the root and in each published package.

## Publish to GitHub Packages

Push a tag with the version. The workflow [`release.yml`](../.github/workflows/release.yml) checks and publishes:

```bash
git tag -a v0.1.0 -m "The first release."
git push origin v0.1.0
```

- **The message of the tag is the text of the GitHub release.** The packages and the commits since the last release follow it. So write there what a user must know. A tag without a message works too.
- A registry that fails stops the GitHub release and the docs. Correct the problem, and start the failed jobs again. The publish skips a version that the registry has already.
- The workflow uses the `GITHUB_TOKEN` that GitHub makes for each run. You do not make a secret.
- The first version of a package is private. To let other people install it, open the settings of the package on GitHub and change its visibility. GitHub does not let you make it private again.
- A prerelease, such as `0.1.0-rc.1`, gets the npm tag `next`. Every other version gets `latest`.
- To try the workflow with no publish, start it from your computer. A dry run is the default:

  ```bash
  gh workflow run release.yml
  ```

**A user of GitHub Packages needs a token,** also for a public package. They put these lines in the `.npmrc` of their home folder:

```ini
@tsdocurator:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

So npm is the better place for most people.

## Publish to npm

npm trusts a workflow only for a package that exists. So the first version goes from your computer, and the next ones go from GitHub.

1. Make an account on npm, turn on two-factor authentication, and make the organization `tsdocurator`.
2. Sign in, and publish the first version. npm asks for your second factor:

   ```bash
   pnpm login
   ```

   ```bash
   pnpm release:publish --registry npm
   ```

3. Tell npm to trust the workflow. This needs npm 11.15 or later. Run it outside this repository, one time for each package:

   ```bash
   npm trust github @tsdocurator/core --file release.yml --repo tsdocurator/tsdocurator --allow-publish
   ```

   npm removes this trust when no publish follows in two days. So do this step when the next version is ready.
4. Turn on the npm job for tags:

   ```bash
   gh variable set PUBLISH_TO_NPM --body true
   ```

There is no `NPM_TOKEN` in this plan. npm ends the direct publish with such a token on 2027-02-28. The script still reads `NPM_TOKEN` when the environment has one.

## The secrets

The workflows read their secrets from GitHub. GitHub never shows a secret again, so keep a copy of each one in a password manager. Never write one in a file that Git has, in an issue, or in a chat.

The file `.env.example` in the root has the names. Set one secret at a time, and `gh` asks for the value:

```bash
gh secret set TSD_TELEGRAM_BOT_TOKEN
```

Or copy `.env.example` to `.env`, write the values there, and send all of them. Git ignores `.env`. Delete it after this command:

```bash
gh secret set --env-file .env
```

The secrets belong to this repository, and not to the organization. Only the workflows of this repository use them, so no other repository can read them.

If somebody sees a secret, make a new one at the service, and set it again. For the bot of Telegram, send `/revoke` to @BotFather.

## The website

[`docs.yml`](../.github/workflows/docs.yml) publishes the docs of each release on Cloudflare Workers, with the docs of the past releases. Everybody can read them. The internal documents ask for a sign-in with GitHub. [`tools/docs-site`](../tools/docs-site/README.md) says how it works, and it costs nothing.

The address is `https://tsdocurator.<subdomain>.workers.dev`. The subdomain belongs to the account of Cloudflare. A domain is not necessary.

The setup, one time:

1. **Cloudflare.** Make an [API token](https://dash.cloudflare.com/profile/api-tokens) from the template "Edit Cloudflare Workers". The page "Workers & Pages" shows the account id and the subdomain. The site gets its address from the subdomain.

   ```bash
   gh secret set TSD_CLOUDFLARE_API_TOKEN
   gh secret set CLOUDFLARE_ACCOUNT_ID
   gh secret set CLOUDFLARE_SUBDOMAIN
   ```

2. **The sign-in.** Make an [OAuth app](https://github.com/organizations/tsdocurator/settings/applications/new) of GitHub. Its homepage is the address of the site. Its callback is the same address with `/auth/callback`. Then make a client secret.

   ```bash
   gh secret set TSD_GITHUB_CLIENT_ID
   gh secret set TSD_GITHUB_CLIENT_SECRET
   node -p "require('node:crypto').randomBytes(32).toString('base64url')" | gh secret set TSD_DOCS_SESSION_KEY
   ```

3. **The readers.** The list has the numbers of GitHub accounts, with a comma between them. This command shows the number of an account:

   ```bash
   gh api users/NAME --jq .id
   gh secret set TSD_DOCS_READERS
   ```

4. **The internal documents.** The workflow reads them with a key for that one repository. First allow deploy keys in the [settings of the organization](https://github.com/organizations/tsdocurator/settings/member_privileges), because a new organization does not. The command `ssh-keygen` asks for a passphrase two times. Leave it empty.

   ```bash
   ssh-keygen -t ed25519 -C docs.yml -f ~/internal-docs-key
   gh repo deploy-key add ~/internal-docs-key.pub --repo tsdocurator/internal-docs --title docs.yml
   gh secret set INTERNAL_DOCS_KEY < ~/internal-docs-key
   rm ~/internal-docs-key ~/internal-docs-key.pub
   ```

5. **Turn it on**, and publish the docs of `main` for a test:

   ```bash
   gh variable set DEPLOY_DOCS --body true
   gh workflow run docs.yml
   ```

With a domain of your own, set the variable `DOCS_URL` to the address. It replaces the address from the subdomain.

To add or remove a reader, set `TSD_DOCS_READERS` again and start `docs.yml` for the last release: `gh workflow run docs.yml --ref v0.1.0`. To sign out every reader, do the same with a new `TSD_DOCS_SESSION_KEY`.

## The messages

[`notify.yml`](../.github/workflows/notify.yml) runs after each build of `main`, each release, and each deploy of the docs, passed or failed. A pull request sends nothing.

| Service  | Gets                                                                                                                                              | Where                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Telegram | The summary: the result, the commit, the jobs that failed, and the links                                                                          | A chat with your bot                           |
| Zulip    | The details: each package with its links, the release notes, the docs, each job with its time, the commits, and the log of each job that failed | The topic `releases`, or `main: CI` for a build |

A service without secrets gets no message, and that is not an error.

1. **Telegram.** Send `/newbot` to [@BotFather](https://t.me/BotFather), and send one message to the new bot. A bot cannot write to a person first. The chat id is in the answer of `https://api.telegram.org/bot<token>/getUpdates`.

   ```bash
   gh secret set TSD_TELEGRAM_BOT_TOKEN
   gh secret set TSD_TELEGRAM_CHAT_ID
   ```

   The answer `chat not found` has two causes. You did not send a message to the bot yet, or the chat id is not the number of your chat. A name such as `@octocat` is not a chat id.

2. **Zulip.** Make the channel `tsdocurator`. Under "Personal settings", "Bots", add a bot of the type "Incoming webhook". This type can only send messages. Its file `zuliprc` has the three values:

   ```bash
   gh secret set ZULIP_SITE
   gh secret set TSD_ZULIP_BOT_EMAIL
   gh secret set ZULIP_API_KEY
   ```

   The variable `ZULIP_CHANNEL` names another channel.

3. **Test it** with a run that is complete. The first command shows the ids:

   ```bash
   gh run list
   gh workflow run notify.yml -f run=ID
   ```

To see the messages of a run and send nothing, use `node scripts/notify.ts --run ID --dry-run`. It needs `GITHUB_REPOSITORY`, and `GITHUB_TOKEN` for the logs.

## Tokens and `.npmrc`

`pnpm release:publish` finds the token, publishes, and leaves nothing behind.

| Where                    | GitHub Packages                                    | npm                                     |
| ------------------------ | -------------------------------------------------- | --------------------------------------- |
| GitHub Actions           | `GITHUB_TOKEN` of the run                          | Trusted publishing, or `NPM_TOKEN`      |
| Your computer            | `GITHUB_TOKEN` or `GH_TOKEN`, else `gh auth token` | `NPM_TOKEN`, else your login from `pnpm login` |

- **A program cannot read a secret of GitHub.** `gh secret list` shows only the names, and GitHub gives the values only to a workflow. So the script takes the token that `gh` has on your computer. To use the secrets of the repository, start the workflow with `gh workflow run`.
- `gh` needs the scope `write:packages`. The script says so when it is missing, with the command to add it.
- **The script writes a temporary `.npmrc`** outside the repository, and gives it to pnpm. The file has the name of a variable. The token is only in the environment of `pnpm publish`.
- pnpm does not put a variable in the token of an `.npmrc` in a repository. A token there would be plain text. So `.npmrc` is in `.gitignore`, and the script does not need one.

To look at a publish from your computer:

```bash
pnpm release:publish --registry github --dry-run
```

It ends with exit code 1 while something is not ready, such as a version that is not set.

## What a package has

- **`dist`**, from `pnpm build`. In the repository a package runs from `src`, and `publishConfig` names the files of `dist`.
- **The license.** The build copies the `LICENSE` of the root into each package. pnpm does not do that for a package that already has the license of WebKrnl in it.
- **A copy of the parts of WebKrnl that it uses**, with their license, in `@tsdocurator/theme` and `@tsdocurator/site`. tsdocurator uses a canary of WebKrnl, and WebKrnl deletes a canary after 20 newer ones. pnpm also refuses a package whose own dependency is a web address. With the copy, a release does not need the canary.

`pnpm check:packages` publishes to a small registry on the computer, installs the packages in an empty project, loads every entry point, compiles the types, and compares a site from the installed command with a site from the source.

**One limit:** the types of the copy use the types of the browser. A project that checks its libraries (`skipLibCheck: false`) needs `DOM` in `lib`.

## The docs of tsdocurator

| Command                | Does                                                         |
| ---------------------- | ------------------------------------------------------------ |
| `pnpm self:docs`       | Builds the docs of this repository, and serves them          |
| `pnpm self:docs:build` | Builds them in `.docs/tsdocurator/`, which Git ignores       |
| `pnpm self:docs:serve` | Serves `.docs/tsdocurator/`                                  |
| `pnpm self:docs:lint`  | Finds the problems of the comments and the documents         |

The website has a config of its own, `tsdocurator.site.ts`. The config of the local docs is `tsdocurator.config.yaml` in the root, and its `out` is the folder of the site. The site is in `.docs/` and not in `docs/`, because `docs/` has these documents.
