/**
 * @fileoverview
 * @summary The built-in workspace hooks: pnpm, npm, Yarn 1, Yarn 2 and later, Bun, TypeScript project references, and a single package.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IWorkspaceHook } from '@tsdocurator/core/plugin';

import {
  detectPackage,
  detectPnpm,
  detectReferences,
  detectWorkspacesField,
} from './managers.io.ts';

/**
 * @summary The built-in workspace hooks, in the order that `discoverWorkspace` asks them.
 * @description pnpm, then npm, Yarn and Bun, then TypeScript project references, then one package.
 * @type {readonly IWorkspaceHook[]}
 * @public
 */
export const BUILT_IN_WORKSPACES: readonly IWorkspaceHook[] = Object.freeze([
  /** A `pnpm-workspace.yaml` file. */
  Object.freeze({ detect: detectPnpm }),
  /** The `workspaces` field of npm, Yarn and Bun. */
  Object.freeze({ detect: detectWorkspacesField }),
  /** The project references of TypeScript. */
  Object.freeze({ detect: detectReferences }),
  /** One package at the root. */
  Object.freeze({ detect: detectPackage }),
]);
