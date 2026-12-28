/**
 * @fileoverview
 * @summary The validators of the plugins.
 * @description
 * They have no I/O. A check that finds a problem says what to change.
 * @author MathAid
 */

import { isRecord } from '../core.schema.ts';
import { validateTagDefinition } from '../doctree/tags/index.ts';
import { MODEL_SCHEMA_VERSION, PLUGIN_HOOK_KINDS, VERSION } from './plugin.const.ts';
import { PluginError } from './plugin.error.ts';
import type { IPlugin, TVersion } from './plugin.types.ts';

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
