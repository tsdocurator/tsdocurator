# Releasing

How the repository goes to GitHub, and how the packages go to GitHub Packages and to npm.

```text
 pnpm build --> packages/*/dist --> pnpm release:publish --+--> GitHub Packages   GITHUB_TOKEN of the workflow
                                                           +--> npm               trusted publishing, no token
```

Nothing is published yet. The scripts are tested against a registry on the computer (`pnpm check:packages`), and not against the two real ones.

## The repository

The repository is [tsdocurator/tsdocurator](https://github.com/tsdocurator/tsdocurator), since 2026-12-26.

- **The organization has the name of the scope.** GitHub Packages takes `@tsdocurator/*` only from an owner with the name `tsdocurator`.
- **Every package has the address of the repository** in `repository`. GitHub Packages and npm compare it with the repository of the workflow, so change both together.
- **The owner checked the name** on 2026-12-28, in trademarks and in code ([`NAMES.md`](NAMES.md)).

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
git tag v0.1.0
git push origin v0.1.0
```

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

The config is `tsdocurator.config.yaml` in the root, and its `out` is the folder of the site. The site is in `.docs/` and not in `docs/`, because `docs/` has these documents.
