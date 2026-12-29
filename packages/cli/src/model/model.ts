/**
 * @fileoverview
 * @summary Runs the whole pipeline on a workspace and returns the linked model: the library form of `tsdocurator json`.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join } from 'node:path';

import { linkModel, resolveReference } from '@tsdocurator/core/linker';
import {
  DIAGNOSTIC_SOURCE,
  PROJECT_ROLE,
  PROJECT_STATUS,
  SEVERITY,
  type IDocModel,
  type ILinkProject,
  type IModelDiagnostic,
  type IProjectExtraction,
} from '@tsdocurator/core/model';
import { extractProjects, type IProjectRequest } from '@tsdocurator/program';
import { discoverExamples, discoverResources } from '@tsdocurator/resources';
import { buildModuleTree, discoverWorkspace } from '@tsdocurator/workspace';

import type { ICreateModelOptions } from './model.types.ts';

/**
 * @summary Runs discovery, extraction, the module trees and the linker on a workspace.
 *
 * @description
 * The function finds the projects of the workspace at `root`, and extracts each config of the
 * projects that are not ignored. Then it builds the module tree of each documented project, and
 * links everything into one {@linkcode IDocModel}. A project with compile errors is `failed` in the
 * model, with its errors in the diagnostics. The function throws only for a bug in tsdocurator.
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
    (project) => project.role !== PROJECT_ROLE.IGNORED && project.config !== undefined,
  );
  const configs = [...new Set(documented.map((project) => project.config as string))];
  const tags = (options.plugins ?? []).flatMap((plugin) => plugin.hooks.tag?.definitions ?? []);
  const requests: IProjectRequest[] = configs.map((config) => ({
    config: join(workspace.root, config),
    includeNonExported: documented.some(
      (project) => project.config === config && project.role !== PROJECT_ROLE.LIBRARY,
    ),
    root: workspace.root,
    ...(tags.length === 0 ? {} : { tags }),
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
      info.role === PROJECT_ROLE.IGNORED || info.config === undefined
        ? undefined
        : extractions.get(info.config);
    if (extraction === undefined) {
      return { info };
    }
    return extraction.status === PROJECT_STATUS.DOCUMENTED
      ? { info, extraction, tree: buildModuleTree(info, extraction) }
      : { info, extraction };
  });
  const model = linkModel({
    root: workspace.root,
    manager: workspace.manager,
    projects,
    diagnostics: workspace.diagnostics,
  });
  const folders = workspace.projects.map((project) => ({ name: project.name, dir: project.dir }));
  const resourceOptions = options.resources === false ? undefined : (options.resources ?? {});
  const ignored = new Set(
    workspace.projects
      .filter((project) => project.role === PROJECT_ROLE.IGNORED)
      .map((project) => project.name),
  );
  const examples =
    options.examples === false
      ? { files: [], diagnostics: [] }
      : discoverExamples(workspace.root, {
          projects: folders,
          ...(options.examples?.exclude === undefined ? {} : { exclude: options.examples.exclude }),
          skip: resourceOptions === undefined ? [] : (resourceOptions.folders ?? ['docs']),
        });
  const exampleFiles = examples.files.filter((file) => !ignored.has(file.project));
  const found = discoverResources(workspace.root, {
    ...(resourceOptions ?? { folders: [], readme: false }),
    projects: folders,
    examples: exampleFiles.map((file) => file.path),
  });
  // The {@link} tags of resources and examples resolve against the model, as the linker does for comments.
  const examplePaths = new Set(exampleFiles.map((file) => file.path));
  const linkProblems: IModelDiagnostic[] = [];
  for (const { target, file, line, project } of found.references) {
    const resolved = resolveReference(model, target, project);
    if (resolved.target === undefined) {
      linkProblems.push({
        source: examplePaths.has(file) ? DIAGNOSTIC_SOURCE.EXAMPLE : DIAGNOSTIC_SOURCE.RESOURCE,
        code: resolved.ambiguous === undefined ? 'unresolved-link' : 'ambiguous-link',
        severity: SEVERITY.WARNING,
        message:
          resolved.ambiguous === undefined
            ? `The reference "${target}" does not resolve to a symbol, a module or a web address.`
            : `The reference "${target}" matches more than one symbol: ${resolved.ambiguous.join(', ')}. Add the import path, for example "${resolved.ambiguous[0]}".`,
        ...(project === undefined ? {} : { project }),
        file,
        line,
      });
    }
  }
  return {
    ...model,
    ...(resourceOptions === undefined ? {} : { resources: found.resources }),
    assets: found.assets,
    ...(found.landing === undefined ? {} : { landing: found.landing }),
    examples: exampleFiles,
    diagnostics: [
      ...model.diagnostics,
      ...examples.diagnostics.filter((entry) => !ignored.has(entry.project ?? '')),
      ...found.diagnostics,
      ...linkProblems,
    ],
  };
}
