/**
 * @fileoverview
 * @summary The errors of the plugins.
 * @description
 * Each error has a `name`, so a caller can find out what went wrong with no look at the message.
 * @author MathAid
 */

import type { TPluginErrorCode } from './plugin.types.ts';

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
  /** The name of the class: `PluginError`. */
  override readonly name = 'PluginError';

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
    this.code = code;
    this.plugin = plugin;
  }
}
