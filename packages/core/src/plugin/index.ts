/**
 * @fileoverview
 * @summary The `@tsdocurator/core/plugin` entry point: the plugin interface.
 * @description
 * This barrel exports the plugin shape, the names of the extension points and the
 * functions that check a plugin. It is the `jdk.javadoc.doclet` of tsdocurator: the
 * interface that plugins, doclets and taglets build on.
 * @example
 * Import the plugin interface
 * ```ts
 * import { definePlugin, MODEL_SCHEMA_VERSION, type IPlugin } from '@tsdocurator/core/plugin';
 * ```
 * @see {@linkcode definePlugin}
 * @author MathAid
 */

export { MODEL_SCHEMA_VERSION, PLUGIN_HOOK_KINDS } from './plugin.const.ts';
export { PluginError } from './plugin.error.ts';
export { assertPlugin, isSchemaCompatible, validatePlugin } from './plugin.schema.ts';
export { definePlugin } from './plugin.ts';
export type {
  IPlugin,
  IPluginHook,
  TPluginHooks,
  ITagHook,
  IWorkspaceHook,
  IWorkspaceLayout,
  TPluginErrorCode,
  TPluginHookKind,
} from './plugin.types.ts';
