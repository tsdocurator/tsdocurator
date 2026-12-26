# Fixtures

Small monorepos that the tests of tsdocurator read. They are test inputs. They are not part of the pnpm workspace of this repository, and ESLint does not lint them. Their comments are test data for the comment parser, so they use different tag styles (TSDoc, JSDoc and Javadoc) on purpose.

`fixtures.json` lists each fixture, its package manager, and the result that a type check of each project must give:

| Value    | Meaning                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------ |
| `clean`  | The project compiles with no errors.                                                             |
| `errors` | The project has a deliberate compile error. tsdocurator must skip it and report it (A-03).       |
| `pnp`    | The project needs Plug'n'Play resolution. A plain `tsc` cannot check it, so the script does not. |

## The fixtures

| Fixture                   | Package manager        | What it covers                                                                                                                                                                                                                                                                                            |
| ------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm-workspace`          | pnpm                   | Nested barrels, an internal barrel, `export *` and `export * as`, an `exports` map with conditions and a wildcard, a JavaScript package with JSDoc types, a package with no barrels (enums, namespaces, overloads, a default export), a package with a compile error, and an application with a decorator |
| `npm-workspaces`          | npm                    | `workspaces` in `package.json`                                                                                                                                                                                                                                                                            |
| `yarn-classic`            | Yarn 1                 | `workspaces` with version ranges                                                                                                                                                                                                                                                                          |
| `yarn-berry-pnp`          | Yarn 4, Plug'n'Play    | No `node_modules` folder                                                                                                                                                                                                                                                                                  |
| `yarn-berry-node-modules` | Yarn 4, `node-modules` | The `workspace:` protocol with a `node_modules` folder                                                                                                                                                                                                                                                    |
| `bun-workspaces`          | Bun                    | `workspaces` with the `workspace:` protocol                                                                                                                                                                                                                                                               |

## Check the fixtures

```bash
pnpm check:fixtures
```

The script copies each fixture to a temporary folder, installs it with its package manager, and type-checks each project. The fixtures have no external dependencies, so the install does not need the network. When a package manager is not installed, the script skips its fixtures and says so. Set `FIXTURES` to a comma-separated list of names to check only some fixtures. Set `KEEP_FIXTURES=1` to keep the temporary copies.
