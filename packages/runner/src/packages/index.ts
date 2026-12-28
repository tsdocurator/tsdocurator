/**
 * @fileoverview
 * @summary Finds the packages of the documented workspace, so that examples use their source.
 * @description
 * An example of a package imports that package. The registry can have an older version of it,
 * or none. So the server maps each import path of the workspace to its source file:
 *
 * ```text
 *   @fx/lib/queue --exports--> ./dist/queue.js --src for dist--> packages/lib/src/queue.ts
 * ```
 *
 * A package whose `exports` do not map to `src` is found through `node_modules`, so it needs
 * its build.
 * @author MathAid
 */

export { readWorkspacePackages } from './packages.ts';
export type { IWorkspacePackages } from './packages.types.ts';
