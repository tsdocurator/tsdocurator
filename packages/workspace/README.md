# @tsdocurator/workspace

This package finds the projects of a workspace, and gives each project a role. It also builds the module tree of each project: the entry points, the barrels, the files and the folders, and the page of each symbol.

To find your first projects, see [Get started](getting-started.md).

## Find the projects

```ts
import { discoverWorkspace } from '@tsdocurator/workspace';

const workspace = discoverWorkspace('/repo');
// workspace.manager: 'pnpm' | 'npm' | 'yarn-classic' | 'yarn-berry' | 'bun' | 'typescript' | 'none'
for (const project of workspace.projects) {
  console.log(project.name, project.dir, project.role, project.config);
}
```

The built-in package managers are pnpm, npm, Yarn 1, Yarn 2 and later, and Bun. TypeScript project references and one package at the root also work. A plugin with a `workspace` hook (for example for Nx or Lerna) is asked first.

A project finds its `tsconfig.json` or `jsconfig.json` in its folder or in the nearest parent folder, so several packages can share one root config.

A folder with `.tsdocurator/app.json` is a [framework project](../app/README.md) that shows the docs. Discovery leaves it out. `isAppProject(folder)` finds one.

The first of these sources with an answer gives the role of a project:

1. The config (`roles`).
2. A plugin.
3. The folder. `apps/` has applications, `packages/` has libraries, and `fixtures/` is ignored.
4. The `package.json`. A package with `bin` is a tool. A private package with no entry point is an application.

## Build a module tree

```ts
import { extractProject } from '@tsdocurator/program';
import { buildModuleTree } from '@tsdocurator/workspace';

const extraction = extractProject({ config: `/repo/${project.config}` });
const tree = buildModuleTree(project, extraction);

tree.imports; // entry points and the barrels they reach
tree.files; // folders and files
tree.canonical['src/utils/clamp.ts:clamp']; // { module: '@fx/lib', name: 'limit', reason: 'entry', ... }
```

- Entry points come from `exports` (or `main`, `module` and `types`). A built target such as `./dist/index.js` maps back to its source file through `outDir` and `rootDir`.
- A barrel is an `index` file, or a file that only re-exports.
- The tree leaves out test files by default (`test/`, `tests/`, `__tests__/`, `*.spec.*`, `*.test.*`).
- The page of a symbol is at the entry point with the shortest path that exports it. The next choices are an `export * as name` on an entry point, the nearest barrel that exports it, and its file. A `@canonical` tag or the `canonical` option names another place.

## Known limit

With Yarn Plug'n'Play, tsdocurator does not resolve modules through `.pnp.cjs` yet, so an import of another package can have no target. Discovery reports this. For now, use `nodeLinker: node-modules`.
