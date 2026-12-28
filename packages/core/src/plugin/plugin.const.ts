/**
 * @fileoverview
 * @summary The constants of the plugins.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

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
export const PLUGIN_HOOK_KINDS = Object.freeze([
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
] as const);

/**
 * @summary The pattern of a version string, for example `1.2.3` or `0.1.0-rc.1`.
 * @type {RegExp}
 */
export const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;
