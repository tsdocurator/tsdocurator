/**
 * @fileoverview
 * @summary The plugin interface of tsdocurator: plugin objects, hook kinds and their checks.
 * @description
 * A plugin is an object with a name, the model schema version that it supports, and one
 * hook object for each extension point that it uses (P-013 in `docs/PROPOSALS.md`). This
 * file defines that shape and the functions that check a plugin before tsdocurator uses it.
 *
 * ```text
 *   IPlugin
 *   +-- name            '@tsdocurator/plugin-theme'
 *   +-- schemaVersion   '0.1.0'  (must be compatible with MODEL_SCHEMA_VERSION)
 *   +-- hooks
 *       +-- workspace   { ... }  (one entry for each hook kind that the plugin uses)
 *       +-- generator   { ... }
 * ```
 *
 * This is the skeleton of milestone M0. Each hook object has no fixed members yet. The
 * milestone that builds an extension point also defines the members of its hook.
 *
 * @example
 * Define a plugin that adds a workspace hook
 * ```ts
 * import { definePlugin } from '@tsdocurator/core/plugin';
 *
 * export default definePlugin({
 *   name: '@tsdocurator/plugin-theme',
 *   schemaVersion: '0.1.0',
 *   hooks: { theme: {} },
 * });
 * ```
 *
 * @throws {PluginError} When a plugin has a wrong shape or an incompatible schema version.
 *
 * @see [P-013: one plugin system](/docs/PROPOSALS.md)
 * @see [Section 4: Plugins](/docs/ARCHITECTURE.md)
 * @author MathAid
 */

import { validateTagDefinition } from '../doctree/tags/index.ts';
import type { ITagDefinition } from '../doctree/doctree.types.ts';
import type { TProjectRole } from '../model/workspace/index.ts';

/**
 * @summary The version of the model schema that this release of tsdocurator makes.
 * @description
 * A plugin declares the schema version that it supports. {@linkcode isSchemaCompatible}
 * compares that version with this one before tsdocurator loads the plugin.
 * @type {string}
 * @constant {'0.1.0'} The first draft of the model schema.
 * @public
 */
export const MODEL_SCHEMA_VERSION = '0.1.0';

/**
 * @summary The names of all extension points that a plugin can use.
 * @description
 * Each name is a key of {@linkcode TPluginHooks}. The list follows the table in section 4
 * of `docs/ARCHITECTURE.md`.
 *
 * | Kind              | Extension point                                   |
 * | ----------------- | ------------------------------------------------- |
 * | `workspace`       | Find projects and read their manifests            |
 * | `programProvider` | Create the TypeScript program of a project        |
 * | `surface`         | Read framework meaning into surfaces              |
 * | `tag`             | Parse and render a custom doc tag (a taglet)      |
 * | `resourceFormat`  | Turn a file into resource content                 |
 * | `spec`            | Read an external spec into the model              |
 * | `modelFormat`     | Import or export another model format             |
 * | `generator`       | Turn the model into output (a doclet)             |
 * | `runnerTransport` | Carry runner protocol messages                    |
 * | `theme`           | Give or extend the design system                  |
 *
 * @type {readonly TPluginHookKind[]}
 * @public
 */
export const PLUGIN_HOOK_KINDS = [
  'workspace',
  'programProvider',
  'surface',
  'tag',
  'resourceFormat',
  'spec',
  'modelFormat',
  'generator',
  'runnerTransport',
  'theme',
] as const;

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
 * In milestone M0 a hook has no fixed members. The milestone that builds an extension
 * point replaces this shape with the members of that hook.
 * @public
 */
export interface IPluginHook {
  /** A member of the hook. The milestone that builds the extension point names them. */
  readonly [member: string]: unknown;
}

/**
 * @summary The `tag` hook: tag definitions that a plugin adds (a Javadoc taglet).
 *
 * @description
 * The hook has one member, `definitions`. {@linkcode createTagRegistry} adds them to the
 * tag registry after the standard tags and the `tsdoc.json` tags, so a plugin can add a
 * tag or change a standard tag. Milestone M1 defines this hook.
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
 * The hook has one member, `detect`. tsdocurator calls the `detect` function of each plugin
 * with the workspace root, in the order of the config, and then the built-in package
 * managers. The first one that returns a layout wins. A hook returns `undefined` when the
 * root is not its kind of workspace. Milestone M3 defines this hook.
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
 * A plugin sets only the entries of the extension points that it uses. A key that is not
 * in {@linkcode PLUGIN_HOOK_KINDS} makes the plugin invalid. The `tag` hook has the shape
 * {@linkcode ITagHook}. The other hooks get their shapes in later milestones.
 * @public
 */
export type TPluginHooks = {
  /** Tag definitions (milestone M1). */
  readonly tag?: ITagHook;
  /** Workspace discovery (milestone M3). */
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
 * tsdocurator loads plugins from the `plugins` list of the config. Before it uses a
 * plugin, it calls {@linkcode assertPlugin}. The built-in behavior of tsdocurator is written
 * as plugins too, so a user can replace it.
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
 * @summary The error that tsdocurator throws when it cannot use a plugin.
 *
 * @description
 * The error has a `code` that tells the cause and, when it is known, the `plugin` name.
 * The message names the plugin, so the user knows which entry of the config to fix.
 *
 * @example
 * Example 1: Catch the error and report the plugin
 * ```ts
 * try {
 *   assertPlugin(candidate);
 * } catch (error) {
 *   if (error instanceof PluginError) console.error(error.plugin, error.code);
 * }
 * ```
 *
 * @example
 * Example 2: Make the error in a loader
 * ```ts
 * throw new PluginError('invalid-plugin', 'The plugin has no name.');
 * ```
 *
 * @public
 */
export class PluginError extends Error {
  /**
   * @summary The cause of the error.
   * @description One of the values of {@linkcode TPluginErrorCode}.
   * @type {TPluginErrorCode}
   */
  readonly code: TPluginErrorCode;

  /**
   * @summary The name of the plugin, when it is known.
   * @description `undefined` when the value has no usable name.
   * @type {string | undefined}
   */
  readonly plugin: string | undefined;

  /**
   * @summary Makes a plugin error.
   * @description Sets the code, the message and the optional plugin name.
   * @param {TPluginErrorCode} code The cause of the error.
   * @param {string} message The text for the user.
   * @param {string} [plugin] The name of the plugin, when it is known.
   */
  constructor(code: TPluginErrorCode, message: string, plugin?: string) {
    super(message);
    this.name = 'PluginError';
    this.code = code;
    this.plugin = plugin;
  }
}

/**
 * @summary The parts of a version string: major, minor and patch.
 * @description The parse result of {@linkcode parseVersion}. A pre-release suffix is ignored.
 */
type TVersion = readonly [major: number, minor: number, patch: number];

/**
 * @summary The pattern of a version string, for example `1.2.3` or `0.1.0-rc.1`.
 * @type {RegExp}
 */
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;

/**
 * @summary Reads a version string.
 * @description
 * Returns the major, minor and patch numbers. Returns `undefined` when the text does not
 * match the pattern `major.minor.patch` with an optional pre-release suffix.
 * @param {string} text The version string.
 * @returns {TVersion | undefined} The three numbers, or `undefined`.
 */
function parseVersion(text: string): TVersion | undefined {
  const match = VERSION.exec(text);
  if (match === null) {
    return undefined;
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * @summary Tells if a plugin built for one model schema version can work with another.
 *
 * @description
 * The function compares two version strings with the rules of semantic versioning. From
 * version 1.0.0, the major numbers must be equal. Before 1.0.0, every minor version can
 * break the schema, so the major and the minor numbers must both be equal. A text that is
 * not a version is never compatible.
 *
 * tsdocurator calls this function before it loads a plugin, so a plugin made for another
 * schema fails early with a clear message (R-08 in `docs/RISKS.md`).
 *
 * @example
 * Example 1: Versions before 1.0.0 need the same minor number
 * ```ts
 * isSchemaCompatible('0.1.4', '0.1.0'); // true
 * isSchemaCompatible('0.2.0', '0.1.0'); // false
 * ```
 *
 * @example
 * Example 2: From 1.0.0, the same major number is enough
 * ```ts
 * isSchemaCompatible('1.4.0', '1.0.2'); // true
 * isSchemaCompatible('2.0.0', '1.9.9'); // false
 * ```
 *
 * @example
 * Example 3: Compare with this release
 * ```ts
 * isSchemaCompatible(plugin.schemaVersion); // compares with MODEL_SCHEMA_VERSION
 * ```
 *
 * @param {string} pluginVersion The schema version that the plugin declares.
 * @param {string} [modelVersion=MODEL_SCHEMA_VERSION] The schema version of the model.
 * @returns {boolean} `true` when the two versions are compatible, else `false`.
 *
 * @public
 */
export function isSchemaCompatible(
  pluginVersion: string,
  modelVersion: string = MODEL_SCHEMA_VERSION,
): boolean {
  const plugin = parseVersion(pluginVersion);
  const model = parseVersion(modelVersion);
  if (plugin === undefined || model === undefined) {
    return false;
  }
  if (plugin[0] !== model[0]) {
    return false;
  }
  return plugin[0] > 0 || plugin[1] === model[1];
}

/**
 * @summary Tells if a value is a plain object.
 * @description Arrays and `null` are not plain objects.
 * @param {unknown} value The value to examine.
 * @returns {boolean} `true` when `value` is an object that is not an array or `null`.
 */
function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @summary Finds every problem in the shape of a plugin.
 *
 * @description
 * The function examines a value that should be an {@linkcode IPlugin}. It returns one
 * message for each problem it finds, or an empty array when the value is a valid plugin.
 * It does not throw. It checks that `name` is a text that is not empty, that
 * `schemaVersion` is a version string, that `hooks` is an object, that each key of
 * `hooks` is a kind in {@linkcode PLUGIN_HOOK_KINDS}, and that each hook is an object.
 *
 * Use this function to show all problems at once, for example in `tsdocurator doctor`. Use
 * {@linkcode assertPlugin} to stop at the first invalid plugin.
 *
 * @example
 * Example 1: A valid plugin has no problems
 * ```ts
 * validatePlugin({ name: 'a', schemaVersion: '0.1.0', hooks: {} }); // []
 * ```
 *
 * @example
 * Example 2: Every problem is listed
 * ```ts
 * validatePlugin({ name: '', schemaVersion: 'one', hooks: { color: {} } });
 * // [
 * //   'The plugin has no name.',
 * //   'The schema version "one" is not a version string such as "0.1.0".',
 * //   'The hook kind "color" is not known. ...',
 * // ]
 * ```
 *
 * @param {unknown} value The value to examine.
 * @returns {string[]} The problems, one message each. Empty when `value` is valid.
 *
 * @public
 */
export function validatePlugin(value: unknown): string[] {
  if (!isRecord(value)) {
    return ['The plugin is not an object.'];
  }
  const problems: string[] = [];
  const { name, schemaVersion, hooks } = value;
  if (typeof name !== 'string' || name.trim() === '') {
    problems.push('The plugin has no name.');
  }
  if (typeof schemaVersion !== 'string' || parseVersion(schemaVersion) === undefined) {
    problems.push(
      `The schema version ${JSON.stringify(schemaVersion)} is not a version string such as "0.1.0".`,
    );
  }
  if (!isRecord(hooks)) {
    problems.push('The plugin has no hooks object.');
    return problems;
  }
  const kinds: readonly string[] = PLUGIN_HOOK_KINDS;
  for (const [kind, hook] of Object.entries(hooks)) {
    if (!kinds.includes(kind)) {
      problems.push(
        `The hook kind "${kind}" is not known. Use one of: ${PLUGIN_HOOK_KINDS.join(', ')}.`,
      );
    } else if (!isRecord(hook)) {
      problems.push(`The "${kind}" hook is not an object.`);
    } else if (kind === 'workspace') {
      if (typeof hook['detect'] !== 'function') {
        problems.push('The "workspace" hook has no "detect" function.');
      }
    } else if (kind === 'tag') {
      const definitions = hook['definitions'];
      if (!Array.isArray(definitions)) {
        problems.push('The "tag" hook has no "definitions" array.');
      } else {
        definitions.forEach((definition: unknown, index) => {
          for (const problem of validateTagDefinition(definition)) {
            problems.push(`Tag definition ${index + 1}: ${problem}`);
          }
        });
      }
    }
  }
  return problems;
}

/**
 * @summary Makes sure that a value is a plugin that this release can use.
 *
 * @description
 * The function calls {@linkcode validatePlugin} and then {@linkcode isSchemaCompatible}.
 * When both pass, it returns normally and TypeScript treats the value as an
 * {@linkcode IPlugin}. Otherwise it throws a {@linkcode PluginError}.
 *
 * The plugin loader calls this function for each entry of the `plugins` list in the
 * config, before it uses the plugin.
 *
 * @example
 * Example 1: Check a module that a loader imported
 * ```ts
 * const candidate: unknown = (await import(specifier)).default;
 * assertPlugin(candidate);
 * candidate.hooks; // typed as TPluginHooks
 * ```
 *
 * @example
 * Example 2: A plugin for another schema version
 * ```ts
 * assertPlugin({ name: 'old', schemaVersion: '9.0.0', hooks: {} });
 * // throws PluginError with the code 'incompatible-schema'
 * ```
 *
 * @param {unknown} value The value to check.
 * @param {string} [modelVersion=MODEL_SCHEMA_VERSION] The schema version of the model.
 * @returns {void} Nothing. The function returns only when `value` is a usable plugin.
 *
 * @throws {PluginError} With the code `invalid-plugin` when the shape is wrong, and with
 * the code `incompatible-schema` when the schema version does not match.
 *
 * @public
 */
export function assertPlugin(
  value: unknown,
  modelVersion: string = MODEL_SCHEMA_VERSION,
): asserts value is IPlugin {
  const name = isRecord(value) && typeof value['name'] === 'string' ? value['name'] : undefined;
  const label = name === undefined || name === '' ? 'A plugin' : `The plugin "${name}"`;
  const problems = validatePlugin(value);
  if (problems.length > 0) {
    throw new PluginError('invalid-plugin', `${label} is not valid. ${problems.join(' ')}`, name);
  }
  const plugin = value as IPlugin;
  if (!isSchemaCompatible(plugin.schemaVersion, modelVersion)) {
    throw new PluginError(
      'incompatible-schema',
      `${label} supports the model schema ${plugin.schemaVersion}. This release makes the model schema ${modelVersion}.`,
      name,
    );
  }
}

/**
 * @summary Checks a plugin and returns it unchanged, with its exact type.
 *
 * @description
 * A plugin module uses this function for its default export. The function calls
 * {@linkcode assertPlugin}, so a mistake shows when the module loads, not later in a
 * build. It returns the same object, with the type `T` that TypeScript inferred.
 *
 * @example
 * Example 1: The default export of a plugin module
 * ```ts
 * export default definePlugin({
 *   name: '@tsdocurator/plugin-theme',
 *   schemaVersion: MODEL_SCHEMA_VERSION,
 *   hooks: { theme: {} },
 * });
 * ```
 *
 * @example
 * Example 2: A wrong hook kind fails at once
 * ```ts
 * definePlugin({ name: 'x', schemaVersion: '0.1.0', hooks: { colour: {} } as never });
 * // throws PluginError with the code 'invalid-plugin'
 * ```
 *
 * @template T The exact type of the plugin object. It must extend {@linkcode IPlugin}.
 * @param {T} plugin The plugin object.
 * @returns {T} The same object.
 *
 * @throws {PluginError} When the plugin is not valid or its schema version does not match.
 *
 * @public
 */
export function definePlugin<T extends IPlugin>(plugin: T): T {
  assertPlugin(plugin);
  return plugin;
}
