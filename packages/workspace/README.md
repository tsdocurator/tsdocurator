# @tsdocurator/workspace

> **Status: milestone M3.**

This package finds the projects of a workspace, gives each project a role, and builds the module tree of each project: its entry points, barrels, files and folders, in two views, and the page of each symbol.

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

The role of a project comes from the config (`roles`), then a plugin, then the folder (`apps/` is an application, `packages/` is a library, `fixtures/` is ignored), then `package.json` (`bin` is a tool, a private package with no entry point is an application).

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
- The page of a symbol is the shallowest entry point that exports it, then an `export * as name` on an entry point, then the nearest barrel that exports it, then its file. A `@canonical` tag or the `canonical` option overrides this.

## Known limit

With Yarn Plug'n'Play, tsdocurator does not resolve modules through `.pnp.cjs` yet, so imports between packages may not resolve. Discovery reports this. Use `nodeLinker: node-modules` until it is supported.
