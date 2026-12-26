/**
 * @fileoverview
 * @summary Runs the whole pipeline on a workspace and returns the linked model: the library form of `altjsdoc json`.
 * @description
 * {@linkcode createModel} is the altjsdoc equivalent of `javax.tools.DocumentationTool`: one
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

import { join } from 'node:path';

import { linkModel, resolveReference } from '@altjsdoc/core/linker';
import type {
  IDocModel,
  IModelDiagnostic,
  ILinkProject,
  IProjectExtraction,
  ProjectRole,
} from '@altjsdoc/core/model';
import type { IPlugin } from '@altjsdoc/core/plugin';
import { extractProjects, type IProjectRequest } from '@altjsdoc/program';
import { discoverResources, markdownLinks } from '@altjsdoc/resources';
import { buildModuleTree, discoverWorkspace } from '@altjsdoc/workspace';

/**
 * @summary The options of {@linkcode createModel}.
 * @public
 */
export interface ICreateModelOptions {
  /** The number of worker threads for the extraction. `0` runs in the current thread. */
  readonly workers?: number;
  /** A package name or path of the TypeScript to use for every project. */
  readonly typescript?: string;
  /** The folder that `typescript` resolves from. Default: the workspace root. */
  readonly typescriptFrom?: string;
  /** Glob of project folders to role, as in `discoverWorkspace`. */
  readonly roles?: Readonly<Record<string, ProjectRole>>;
  /** Project folder to tsconfig or jsconfig, both relative to the root, for projects whose config is not found. */
  readonly configs?: Readonly<Record<string, string>>;
  /** Plugins with workspace hooks. */
  readonly plugins?: readonly IPlugin[];
  /** The resources to find, or `false` for none. Default: the READMEs and `docs/`. */
  readonly resources?: false | ICreateModelResources;
}

/**
 * @summary The resource options of {@linkcode createModel}.
 * @public
 */
export interface ICreateModelResources {
  /** The folders of Markdown documents, relative to the workspace root. Default: `["docs"]`. */
  readonly folders?: readonly string[];
  /** Adds the README of the root and of each project. Default: `true`. */
  readonly readme?: boolean;
  /** Globs of Markdown files to leave out. */
  readonly exclude?: readonly string[];
  /** The target locales, to find whole-file translations. */
  readonly locales?: readonly string[];
}

/**
 * @summary Runs discovery, extraction, the module trees and the linker on a workspace.
 *
 * @description
 * The function discovers the projects of the workspace at `root`, extracts each config of
 * the projects that are not ignored, builds the module tree of each documented project,
 * and links everything into one {@linkcode IDocModel}. A project with compile errors is
 * `failed` in the model, with its errors in the diagnostics. The function throws only for
 * a bug in altjsdoc.
 *
 * @example
 * Example 1: The default run
 * ```ts
 * const model = await createModel(process.cwd());
 * ```
 *
 * @example
 * Example 2: One thread and a named TypeScript
 * ```ts
 * await createModel('/repo', { workers: 0, typescript: '@typescript/typescript6' });
 * ```
 *
 * @param {string} root The workspace root.
 * @param {ICreateModelOptions} [options={}] Workers, TypeScript, roles and plugins.
 * @returns {Promise<IDocModel>} The linked model.
 *
 * @public
 */
export async function createModel(
  root: string,
  options: ICreateModelOptions = {},
): Promise<IDocModel> {
  const workspace = discoverWorkspace(root, {
    ...(options.roles === undefined ? {} : { roles: options.roles }),
    ...(options.configs === undefined ? {} : { configs: options.configs }),
    ...(options.plugins === undefined ? {} : { plugins: options.plugins }),
  });
  const documented = workspace.projects.filter(
    (project) => project.role !== 'ignored' && project.config !== undefined,
  );
  const configs = [...new Set(documented.map((project) => project.config as string))];
  const requests: IProjectRequest[] = configs.map((config) => ({
    config: join(workspace.root, config),
    includeNonExported: documented.some(
      (project) => project.config === config && project.role !== 'library',
    ),
    ...(options.typescript === undefined
      ? {}
      : {
          typescript: options.typescript,
          typescriptFrom: options.typescriptFrom ?? workspace.root,
        }),
  }));
  const results = await extractProjects(
    requests,
    options.workers === undefined ? {} : { workers: options.workers },
  );
  const extractions = new Map<string, IProjectExtraction>(
    configs.map((config, index) => [config, results[index] as IProjectExtraction]),
  );
  const projects: ILinkProject[] = workspace.projects.map((info) => {
    const extraction =
      info.role === 'ignored' || info.config === undefined
        ? undefined
        : extractions.get(info.config);
    if (extraction === undefined) {
      return { info };
    }
    return extraction.status === 'documented'
      ? { info, extraction, tree: buildModuleTree(info, extraction) }
      : { info, extraction };
  });
  const model = linkModel({
    root: workspace.root,
    manager: workspace.manager,
    projects,
    diagnostics: workspace.diagnostics,
  });
  if (options.resources === false) {
    return model;
  }
  const found = discoverResources(workspace.root, {
    ...options.resources,
    projects: workspace.projects.map((project) => ({ name: project.name, dir: project.dir })),
  });
  // The {@link} tags of a resource resolve against the model, as the linker does for comments.
  const linkProblems: IModelDiagnostic[] = [];
  for (const resource of found.resources) {
    for (const reference of markdownLinks(resource.body).references) {
      const resolved = resolveReference(model, reference.target, resource.project);
      if (resolved.target === undefined) {
        linkProblems.push({
          source: 'resource',
          code: resolved.ambiguous === undefined ? 'unresolved-link' : 'ambiguous-link',
          severity: 'warning',
          message:
            resolved.ambiguous === undefined
              ? `The reference "${reference.target}" does not resolve to a symbol, a module or a web address.`
              : `The reference "${reference.target}" matches more than one symbol: ${resolved.ambiguous.join(', ')}. Add the import path, for example "${resolved.ambiguous[0]}".`,
          ...(resource.project === undefined ? {} : { project: resource.project }),
          file: resource.path,
          line: resource.bodyLine + reference.line - 1,
        });
      }
    }
  }
  return {
    ...model,
    resources: found.resources,
    assets: found.assets,
    diagnostics: [...model.diagnostics, ...found.diagnostics, ...linkProblems],
  };
}
