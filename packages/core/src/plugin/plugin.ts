/**
 * @fileoverview
 * @summary The plugin interface of tsdocurator: plugin objects, hook kinds and their checks.
 * @description
 * A plugin is an object with a name, the version of the model schema that it supports, and its
 * hooks. It has one hook object for each extension point that it uses (P-013). This file defines
 * that shape and the functions that check a plugin before tsdocurator uses it.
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
 * The hooks `tag` and `workspace` work. The other hooks have a name, and no fixed members yet.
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
 * @author MathAid
 */

import { assertPlugin } from './plugin.schema.ts';
import type { IPlugin } from './plugin.types.ts';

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
