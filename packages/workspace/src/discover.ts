/**
 * @fileoverview
 * @summary Finds the projects of a workspace, the config of each project, and its role.
 * @description
 * {@linkcode discoverWorkspace} is step 1 of the pipeline (section 5 of
 * `docs/ARCHITECTURE.md`):
 *
 * ```text
 *   root --workspace hook--> globs --expand--> project folders
 *                                                   |
 *        for each folder: package.json --> manifest, name
 *                         tsconfig.json / jsconfig.json (here or in a parent) --> config
 *                         config roles > plugin roles > folder > manifest hints --> role
 * ```
 *
 * Several projects can share one config. WebKrnl, for example, has one root
 * `tsconfig.json` for all its packages. The module tree then reads only the files in the
 * folder of each project.
 *
 * @example
 * Find the projects of a repository
 * ```ts
 * const workspace = discoverWorkspace('/repo');
 * workspace.projects.map((project) => [project.name, project.role]);
 * ```
 * @author MathAid
 */

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';

import type {
  IPackageManifest,
  IProjectInfo,
  IWorkspace,
  IWorkspaceDiagnostic,
  TJsonValue,
  TProjectRole,
} from '@tsdocurator/core/model';
import type { IPlugin, IWorkspaceLayout } from '@tsdocurator/core/plugin';

import { isAppProject } from './folder.ts';
import { expandWorkspaceGlobs, globToRegExp } from './glob.ts';
import { BUILT_IN_WORKSPACES, isRecord, readJson } from './managers.ts';

/**
 * @summary The options of {@linkcode discoverWorkspace}.
 * @public
 */
export interface IDiscoverOptions {
  /** Plugins with `workspace` hooks. They are asked before the built-in package managers. */
  readonly plugins?: readonly IPlugin[];
  /** Glob of project folders to role. This has precedence over every other source of a role. */
  readonly roles?: Readonly<Record<string, TProjectRole>>;
  /** Project folder to config path, both relative to the root, for projects whose config is not found. */
  readonly configs?: Readonly<Record<string, string>>;
}

/**
 * @summary The first folder names that give a role by convention (section 6.2 of the architecture).
 * @type {Readonly<Record<string, TProjectRole>>}
 */
const FOLDER_ROLES: Readonly<Record<string, TProjectRole>> = {
  /** Applications. */
  apps: 'application',
  /** Applications. */
  app: 'application',
  /** Libraries. */
  packages: 'library',
  /** Libraries. */
  modules: 'library',
  /** Libraries. */
  libs: 'library',
  /** Not documented. */
  e2e: 'ignored',
  /** Not documented. */
  fixtures: 'ignored',
  /** Not documented. */
  examples: 'ignored',
};

/**
 * @summary The config file names, in the order that discovery tries them.
 * @type {readonly string[]}
 */
const CONFIG_NAMES: readonly string[] = ['tsconfig.json', 'jsconfig.json'];

/**
 * @summary Reads the parts of `package.json` that tsdocurator uses.
 * @param {unknown} value The parsed `package.json`.
 * @returns {IPackageManifest} The parts that have the right type.
 */
function manifestOf(value: unknown): IPackageManifest {
  if (!isRecord(value)) {
    return {};
  }
  const text = (key: string): string | undefined =>
    typeof value[key] === 'string' ? (value[key] as string) : undefined;
  const name = text('name');
  const version = text('version');
  const description = text('description');
  const main = text('main');
  const module = text('module');
  const types = text('types') ?? text('typings');
  return {
    ...(name === undefined ? {} : { name }),
    ...(version === undefined ? {} : { version }),
    ...(description === undefined ? {} : { description }),
    ...(typeof value['private'] === 'boolean' ? { private: value['private'] } : {}),
    ...(value['exports'] === undefined ? {} : { exports: value['exports'] as TJsonValue }),
    ...(main === undefined ? {} : { main }),
    ...(module === undefined ? {} : { module }),
    ...(types === undefined ? {} : { types }),
    ...(value['bin'] === undefined ? {} : { bin: value['bin'] as TJsonValue }),
  };
}

/**
 * @summary Finds the config of a project: in its folder, else in the nearest parent folder up to the root.
 * @param {string} root The root folder of the workspace.
 * @param {string} dir The project folder, relative to the root.
 * @returns {string | undefined} The config path relative to the root, or `undefined`.
 */
function findConfig(root: string, dir: string): string | undefined {
  let current = dir;
  for (;;) {
    for (const name of CONFIG_NAMES) {
      const path = current === '' ? name : `${current}/${name}`;
      if (existsSync(join(root, path))) {
        return path;
      }
    }
    if (current === '') {
      return undefined;
    }
    const slash = current.lastIndexOf('/');
    current = slash < 0 ? '' : current.slice(0, slash);
  }
}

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
    return { role: 'tool', roleSource: 'manifest' };
  }
  const entry = manifest.exports ?? manifest.main ?? manifest.module ?? manifest.types;
  if (manifest.private === true && entry === undefined) {
    return { role: 'application', roleSource: 'manifest' };
  }
  return { role: 'library', roleSource: 'manifest' };
}

/**
 * @summary Finds the projects of a workspace, the config of each project, and its role.
 *
 * @description
 * The function asks the `workspace` hook of each plugin, then the built-in hooks (pnpm,
 * npm, Yarn, Bun, TypeScript project references, one package), and uses the first layout
 * that one returns. It expands the globs of the layout to the folders that have a
 * `package.json`, and reads each one:
 *
 * - the name: the package name, else the folder name;
 * - the config: `options.configs`, else a `tsconfig.json` or `jsconfig.json` in the
 *   folder or in the nearest parent folder;
 * - the role: `options.roles`, else the plugin roles, else the folder convention
 *   (`apps/` is an application, `packages/` is a library), else the manifest (`bin` is a
 *   tool, a private package with no entry point is an application, else a library).
 *
 * It reports a folder with no readable `package.json`, a project with no config, and a
 * Yarn Plug'n'Play workspace, whose imports between packages may not resolve (R-03).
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
  // The real path, so it matches the file names that TypeScript reports. On Windows a
  // short name such as ZBOOK1~1 and its long name would not match.
  const absolute = existsSync(resolve(root)) ? realpathSync.native(resolve(root)) : resolve(root);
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
    return { root: absolute.replace(/\\/g, '/'), manager: 'none', projects: [], diagnostics };
  }
  if (layout.manager === 'yarn-berry') {
    const yarnrc = existsSync(join(absolute, '.yarnrc.yml'))
      ? readFileSync(join(absolute, '.yarnrc.yml'), 'utf8')
      : '';
    const linker = /^nodeLinker:\s*["']?([\w-]+)/m.exec(yarnrc)?.[1] ?? 'pnp';
    if (linker === 'pnp') {
      diagnostics.push({
        code: 'pnp-resolution',
        severity: 'warning',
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
    const raw = readJson(join(absolute, dir, 'package.json'));
    const folderName =
      dir === ''
        ? (absolute.replace(/\\/g, '/').split('/').pop() ?? 'root')
        : (dir.split('/').pop() as string);
    if (raw === undefined) {
      diagnostics.push({
        code: 'no-manifest',
        severity: 'warning',
        message: 'The package.json cannot be read.',
        project: folderName,
        file: 'package.json',
      });
    }
    const manifest = manifestOf(raw);
    const name = manifest.name ?? folderName;
    const config = options.configs?.[dir] ?? findConfig(absolute, dir);
    if (config === undefined) {
      diagnostics.push({
        code: 'no-config',
        severity: 'error',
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
