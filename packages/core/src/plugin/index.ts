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

export {
  MODEL_SCHEMA_VERSION,
  PLUGIN_HOOK_KINDS,
  PluginError,
  assertPlugin,
  definePlugin,
  isSchemaCompatible,
  validatePlugin,
  type IPlugin,
  type IPluginHook,
  type TPluginHooks,
  type ITagHook,
  type IWorkspaceHook,
  type IWorkspaceLayout,
  type TPluginErrorCode,
  type TPluginHookKind,
} from './plugin.ts';
