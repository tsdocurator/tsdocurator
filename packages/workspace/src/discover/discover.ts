/**
 * @fileoverview
 * @summary Finds the projects of a workspace, the config of each project, and its role.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join } from 'node:path';

import {
  PROJECT_ROLE,
  SEVERITY,
  type IPackageManifest,
  type IProjectInfo,
  type IWorkspace,
  type IWorkspaceDiagnostic,
  type TProjectRole,
} from '@tsdocurator/core/model';
import type { IWorkspaceLayout } from '@tsdocurator/core/plugin';

import { isAppProject } from '../folder/index.ts';
import { expandWorkspaceGlobs, globToRegExp } from '../glob/index.ts';
import { BUILT_IN_WORKSPACES, readJson } from '../managers/index.ts';
import { MANAGER, MANIFEST } from '../managers/managers.const.ts';
import { FOLDER_ROLES } from './discover.const.ts';
import { findConfig, realRoot, yarnLinker } from './discover.io.ts';
import type { IDiscoverOptions } from './discover.types.ts';
import { manifestOf } from './discover.utils.ts';

/**
 * @summary Finds the role of a project, and where the role came from.
 * @param {string} dir The project folder, relative to the root.
 * @param {IPackageManifest} manifest The manifest of the project.
 * @param {IDiscoverOptions} options The options, with the configured roles.
 * @param {IWorkspaceLayout} layout The layout, with the roles of a plugin.
 * @returns {Pick<IProjectInfo, "role" | "roleSource">} The role and its source.
 */
function roleOf(
  dir: string,
  manifest: IPackageManifest,
  options: IDiscoverOptions,
  layout: IWorkspaceLayout,
): Pick<IProjectInfo, 'role' | 'roleSource'> {
  for (const [glob, role] of Object.entries(options.roles ?? {})) {
    if (globToRegExp(glob).test(dir)) {
      return { role, roleSource: 'config' };
    }
  }
  const pluginRole =
    layout.roles !== undefined && Object.hasOwn(layout.roles, dir) ? layout.roles[dir] : undefined;
  if (pluginRole !== undefined) {
    return { role: pluginRole, roleSource: 'plugin' };
  }
  const first = dir.split('/')[0] ?? '';
  if (dir !== '' && Object.hasOwn(FOLDER_ROLES, first)) {
    return { role: FOLDER_ROLES[first] as TProjectRole, roleSource: 'folder' };
  }
  if (manifest.bin !== undefined) {
    return { role: PROJECT_ROLE.TOOL, roleSource: 'manifest' };
  }
  const entry = manifest.exports ?? manifest.main ?? manifest.module ?? manifest.types;
  if (manifest.private === true && entry === undefined) {
    return { role: PROJECT_ROLE.APPLICATION, roleSource: 'manifest' };
  }
  return { role: PROJECT_ROLE.LIBRARY, roleSource: 'manifest' };
}

/**
 * @summary Finds the projects of a workspace, the config of each project, and its role.
 *
 * @description
 * The function asks the `workspace` hook of each plugin, and then the built-in hooks (pnpm, npm,
 * Yarn, Bun, TypeScript project references, one package). It uses the first layout that it gets. It
 * expands the globs of the layout to the folders that have a `package.json`, and reads each one:
 *
 * - The name: the package name, else the folder name.
 * - The config: `options.configs`, else a `tsconfig.json` or `jsconfig.json` in the folder or in the
 *   nearest parent folder.
 * - The role. It comes from `options.roles`, else the plugin, else the folder (`apps/` has
 *   applications, `packages/` has libraries), else the manifest. In the manifest, `bin` is a tool,
 *   and a private package with no entry point is an application. All others are libraries.
 *
 * It reports a folder with no readable `package.json`, a project with no config, and a Yarn
 * Plug'n'Play workspace. In such a workspace, an import of another package can have no target
 * (R-03).
 *
 * @example
 * Example 1: The default discovery
 * ```ts
 * const { manager, projects } = discoverWorkspace('/repo'); // manager: 'pnpm'
 * ```
 *
 * @example
 * Example 2: A role and a config from the tsdocurator config
 * ```ts
 * discoverWorkspace('/repo', { roles: { 'tools/*': 'tool' }, configs: { 'apps/web': 'apps/web/tsconfig.app.json' } });
 * ```
 *
 * @param {string} root The root folder of the workspace.
 * @param {IDiscoverOptions} [options={}] Plugins, roles and configs.
 * @returns {IWorkspace} The manager, the projects in folder order, and the problems.
 *
 * @public
 */
export function discoverWorkspace(root: string, options: IDiscoverOptions = {}): IWorkspace {
  const absolute = realRoot(root);
  const diagnostics: IWorkspaceDiagnostic[] = [];
  const hooks = [
    ...(options.plugins ?? []).flatMap((plugin) =>
      plugin.hooks.workspace === undefined ? [] : [plugin.hooks.workspace],
    ),
    ...BUILT_IN_WORKSPACES,
  ];
  let layout: IWorkspaceLayout | undefined;
  for (const hook of hooks) {
    layout = hook.detect(absolute);
    if (layout !== undefined) {
      break;
    }
  }
  if (layout === undefined) {
    return { root: absolute.replace(/\\/g, '/'), manager: MANAGER.NONE, projects: [], diagnostics };
  }
  if (layout.manager === MANAGER.YARN_BERRY) {
    if (yarnLinker(absolute) === 'pnp') {
      diagnostics.push({
        code: 'pnp-resolution',
        severity: SEVERITY.WARNING,
        message:
          'The workspace uses Yarn Plug\'n\'Play. tsdocurator does not resolve modules through .pnp.cjs yet, so imports between packages may not resolve. Set "nodeLinker: node-modules" in .yarnrc.yml to avoid this.',
      });
    }
  }
  // A framework project shows the docs, so it is not a part of them.
  const folders = expandWorkspaceGlobs(absolute, layout.patterns).filter(
    (dir) => dir === '' || !isAppProject(join(absolute, dir)),
  );
  const projects: IProjectInfo[] = folders.map((dir) => {
    const raw = readJson(join(absolute, dir, MANIFEST));
    const folderName =
      dir === ''
        ? (absolute.replace(/\\/g, '/').split('/').pop() ?? 'root')
        : (dir.split('/').pop() as string);
    if (raw === undefined) {
      diagnostics.push({
        code: 'no-manifest',
        severity: SEVERITY.WARNING,
        message: 'The package.json cannot be read.',
        project: folderName,
        file: MANIFEST,
      });
    }
    const manifest = manifestOf(raw);
    const name = manifest.name ?? folderName;
    const config = options.configs?.[dir] ?? findConfig(absolute, dir);
    if (config === undefined) {
      diagnostics.push({
        code: 'no-config',
        severity: SEVERITY.ERROR,
        message:
          'No tsconfig.json or jsconfig.json covers this project. Add one, or set its path in "workspace.configs".',
        project: name,
      });
    }
    return {
      name,
      dir,
      ...roleOf(dir, manifest, options, layout as IWorkspaceLayout),
      ...(config === undefined ? {} : { config }),
      manifest,
    };
  });
  return { root: absolute.replace(/\\/g, '/'), manager: layout.manager, projects, diagnostics };
}
