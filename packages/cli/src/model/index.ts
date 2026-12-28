/**
 * @fileoverview
 * @summary Runs the whole pipeline on a workspace and returns the linked model: the library form of `tsdocurator json`.
 * @description
 * {@linkcode createModel} is the tsdocurator equivalent of `javax.tools.DocumentationTool`: one
 * call that runs steps 1 to 6 of the pipeline (section 5 of `docs/ARCHITECTURE.md`):
 *
 * ```text
 *   discoverWorkspace --> one request for each config --> extractProjects (workers)
 *        --> buildModuleTree for each project --> linkModel --> IDocModel
 * ```
 *
 * Projects that share a config share one extraction. A config is read with
 * `includeNonExported` when one of its projects is not a library.
 *
 * @example
 * Make the model of a repository
 * ```ts
 * const model = await createModel('/repo');
 * Object.keys(model.symbols).length;
 * ```
 * @author MathAid
 */

export { createModel } from './model.ts';
export type {
  ICreateModelExamples,
  ICreateModelOptions,
  ICreateModelResources,
} from './model.types.ts';
