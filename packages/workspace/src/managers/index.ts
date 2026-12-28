/**
 * @fileoverview
 * @summary The built-in workspace hooks: pnpm, npm, Yarn 1, Yarn 2 and later, Bun, TypeScript project references, and a single package.
 * @description
 * Each built-in package manager is a {@linkcode IWorkspaceHook}, the same shape that a
 * workspace plugin gives (P-023 in `docs/PROPOSALS.md`). `discoverWorkspace` asks the
 * plugins first, then these hooks in this order:
 *
 * ```text
 *   pnpm-workspace.yaml? --> pnpm
 *   package.json "workspaces"? --> yarn-berry | yarn-classic | bun | npm  (packageManager field, then lock files)
 *   tsconfig.json "references"? --> typescript
 *   package.json? --> none (one package at the root)
 * ```
 *
 * @example
 * Find the layout of a root with the built-in hooks
 * ```ts
 * for (const hook of BUILT_IN_WORKSPACES) {
 *   const layout = hook.detect(root);
 *   if (layout !== undefined) return layout;
 * }
 * ```
 * @author MathAid
 */

export { BUILT_IN_WORKSPACES } from './managers.ts';
export { isRecord, readPnpmPackages } from './managers.utils.ts';
export { readJson } from './managers.io.ts';
