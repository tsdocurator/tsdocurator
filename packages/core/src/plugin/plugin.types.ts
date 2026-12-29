/**
 * @fileoverview
 * @summary The types of the plugins.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { ITagDefinition } from '../doctree/doctree.types.ts';
import type { TProjectRole } from '../model/workspace/workspace.types.ts';
import type { PLUGIN_HOOK_KINDS } from './plugin.const.ts';

/**
 * @summary The name of one extension point.
 * @description
 * A union of the names in {@linkcode PLUGIN_HOOK_KINDS}.
 * @public
 */
export type TPluginHookKind = (typeof PLUGIN_HOOK_KINDS)[number];

/**
 * @summary The object that a plugin gives for one extension point.
 * @description
 * This is the shape of a hook that tsdocurator does not use yet. It has no fixed members.
 * @public
 */
export interface IPluginHook {
  /** A member of the hook. */
  readonly [member: string]: unknown;
}

/**
 * @summary The `tag` hook: tag definitions that a plugin adds (a Javadoc taglet).
 *
 * @description
 * The hook has one member, `definitions`. {@linkcode createTagRegistry} adds them to the tag
 * registry after the standard tags and the `tsdoc.json` tags. So a plugin can add a tag or change a
 * standard tag.
 *
 * @example
 * Example 1: A plugin that adds a block tag
 * ```ts
 * definePlugin({
 *   name: 'routes',
 *   schemaVersion: MODEL_SCHEMA_VERSION,
 *   hooks: { tag: { definitions: [{ name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] }] } },
 * });
 * ```
 *
 * @example
 * Example 2: A plugin that makes `@note` an inline tag too
 * ```ts
 * hooks: { tag: { definitions: [{ name: 'note', syntax: 'text', placements: ['block', 'inline'], standards: ['tsdocurator'] }] } }
 * ```
 *
 * @public
 */
export interface ITagHook {
  /** The tag definitions that the plugin adds, in order. */
  readonly definitions: readonly ITagDefinition[];
}

/**
 * @summary What a workspace hook found: the package manager and the folders of its projects.
 * @public
 */
export interface IWorkspaceLayout {
  /** The name of the package manager or tool, for example `nx`. */
  readonly manager: string;
  /** The globs of the project folders, relative to the root, as in `pnpm-workspace.yaml`. A `!` before a glob excludes folders. */
  readonly patterns: readonly string[];
  /** The role of each project folder that the tool knows, for example from the Nx `projectType`. */
  readonly roles?: Readonly<Record<string, TProjectRole>>;
}

/**
 * @summary The `workspace` hook: finds the projects of a kind of workspace (P-023).
 *
 * @description
 * The hook has one member, `detect`. tsdocurator calls the `detect` function of each plugin with
 * the workspace root, in the order of the config, and then the built-in package managers. The first
 * one that returns a layout wins. A hook returns `undefined` when the root is not its kind of
 * workspace.
 *
 * @example
 * Example 1: A hook for Lerna
 * ```ts
 * hooks: {
 *   workspace: {
 *     detect: (root) => {
 *       const file = join(root, 'lerna.json');
 *       return existsSync(file) ? { manager: 'lerna', patterns: JSON.parse(readFileSync(file, 'utf8')).packages } : undefined;
 *     },
 *   },
 * }
 * ```
 *
 * @example
 * Example 2: A hook that sets roles
 * ```ts
 * detect: () => ({ manager: 'nx', patterns: ['apps/*', 'libs/*'], roles: { 'apps/web': 'application' } })
 * ```
 *
 * @public
 */
export interface IWorkspaceHook {
  /** Returns the layout of the workspace at the root, or `undefined` when the root is not this kind of workspace. */
  readonly detect: (root: string) => IWorkspaceLayout | undefined;
}

/**
 * @summary The hooks of a plugin, one optional entry for each extension point.
 * @description
 * A plugin sets only the entries of the extension points that it uses. A key that is not in
 * {@linkcode PLUGIN_HOOK_KINDS} makes the plugin invalid. The `tag` hook has the shape
 * {@linkcode ITagHook}. The `workspace` hook has the shape {@linkcode IWorkspaceHook}. The other
 * hooks have no fixed shape yet.
 * @public
 */
export type TPluginHooks = {
  /** Tag definitions. */
  readonly tag?: ITagHook;
  /** Workspace discovery. */
  readonly workspace?: IWorkspaceHook;
} & { readonly [K in Exclude<TPluginHookKind, 'tag' | 'workspace'>]?: IPluginHook };

/**
 * @summary A tsdocurator plugin.
 *
 * @description
 * A plugin has three members. `name` identifies the plugin in messages, usually its
 * package name. `schemaVersion` is the version of the model schema that the plugin
 * supports. `hooks` holds one object for each extension point that the plugin uses.
 *
 * `createModel` of `@tsdocurator/cli` takes the plugins in its option `plugins`. The config file
 * has no list of plugins yet. {@linkcode definePlugin} checks a plugin with
 * {@linkcode assertPlugin}.
 *
 * @example
 * Example 1: A plugin with one hook
 * ```ts
 * const plugin: IPlugin = {
 *   name: '@tsdocurator/plugin-theme',
 *   schemaVersion: '0.1.0',
 *   hooks: { theme: {} },
 * };
 * ```
 *
 * @example
 * Example 2: A plugin with two hooks
 * ```ts
 * const plugin: IPlugin = {
 *   name: 'docs-theme',
 *   schemaVersion: '0.1.0',
 *   hooks: { theme: {}, generator: {} },
 * };
 * ```
 *
 * @public
 */
export interface IPlugin {
  /** The name of the plugin in messages, usually its package name. */
  readonly name: string;
  /** The version of the model schema that the plugin supports, for example `0.1.0`. */
  readonly schemaVersion: string;
  /** One hook object for each extension point that the plugin uses. */
  readonly hooks: TPluginHooks;
}

/**
 * @summary The code of a {@linkcode PluginError}.
 * @description
 * `invalid-plugin`: the value does not have the shape of {@linkcode IPlugin}.
 * `incompatible-schema`: the schema version of the plugin does not match this release.
 * @public
 */
export type TPluginErrorCode = 'invalid-plugin' | 'incompatible-schema';

/**
 * @summary The parts of a version string: major, minor and patch.
 * @description The parse result of `parseVersion`. A pre-release suffix is ignored.
 */
export type TVersion = readonly [major: number, minor: number, patch: number];
