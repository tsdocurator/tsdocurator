/**
 * @fileoverview
 * @summary The tsdocurator config file: its types, `defineConfig`, and the loader for JSON, YAML, TypeScript and JavaScript.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { dirname, isAbsolute, join, resolve } from 'node:path';
import Ajv from 'ajv';
import { parse as parseYaml } from 'yaml';
import { isThere, readText } from '../cli.io.ts';
import { CONFIG_FILES } from './config.const.ts';
import { ConfigError } from './config.error.ts';
import { importModule } from './config.io.ts';
import type { ILoadedConfig, ITsdocuratorConfig } from './config.types.ts';

/**
 * @summary Returns a config as it is, with its type, for editor completion in a TypeScript or JavaScript config file.
 *
 * @description
 * The function does nothing at run time. Its type gives completion and hover docs for
 * every option. The loader still checks the config against the schema.
 *
 * @example
 * Example 1: A config with a news feed
 * ```ts
 * export default defineConfig({ site: { news: { feed: 'docs/news.md', count: 3 } } });
 * ```
 *
 * @example
 * Example 2: A brand accent
 * ```ts
 * export default defineConfig({ theme: { tokens: { base: { 'color.primary': '#7a3db8' } } } });
 * ```
 *
 * @param {ITsdocuratorConfig} config The config.
 * @returns {ITsdocuratorConfig} The same config.
 *
 * @public
 */
export function defineConfig(config: ITsdocuratorConfig): ITsdocuratorConfig {
  return config;
}

/**
 * @summary The validator of the config schema, made on first use.
 * @type {((value: unknown) => string[]) | undefined}
 */
let validator: ((value: unknown) => string[]) | undefined;

/**
 * @summary Checks a value against the config schema.
 * @param {unknown} value The value.
 * @returns {string[]} The problems, as `path: message`. Empty when the value is valid.
 * @public
 */
export function configProblems(value: unknown): string[] {
  if (validator === undefined) {
    const schema: object = JSON.parse(
      readText(new URL('../../schema/config.schema.json', import.meta.url)),
    );
    const ajv = new Ajv.default({ allErrors: true, strict: false });
    const validate = ajv.compile(schema);
    validator = (input) =>
      validate(input)
        ? []
        : (validate.errors ?? []).map((error) => {
            const extra =
              error.keyword === 'additionalProperties'
                ? ` "${String((error.params as Readonly<Record<string, unknown>>)['additionalProperty'])}"`
                : '';
            return `${error.instancePath === '' ? '/' : error.instancePath}: ${error.message ?? 'is not valid'}${extra}`;
          });
  }
  return validator(value);
}

/**
 * @summary Reads a config file of any supported format.
 * @param {string} file The path of the file.
 * @returns {Promise<unknown>} The value in the file.
 * @throws {ConfigError} When the file cannot be read or parsed.
 */
async function readConfigFile(file: string): Promise<unknown> {
  try {
    if (/\.(ts|mts|mjs|js)$/.test(file)) {
      const module = await importModule(file);
      return module.default ?? module.config;
    }
    // A byte order mark at the start is not part of the JSON or the YAML.
    const text = readText(file).replace(/^\uFEFF/, '');
    return /\.ya?ml$/.test(file) ? parseYaml(text) : JSON.parse(text);
  } catch (error) {
    throw new ConfigError(file, [`It cannot be read: ${(error as Error).message}`]);
  }
}

/**
 * @summary Finds, reads and checks the config of a workspace.
 *
 * @description
 * With `file`, the function reads that file. Without it, it reads the first file of
 * {@linkcode CONFIG_FILES} in the workspace root. A workspace with no config file gets an
 * empty config. The function checks the config against the schema and throws a
 * {@linkcode ConfigError} with every problem when it breaks it.
 *
 * A TypeScript config runs through the type stripping of Node.js, so it can use only
 * syntax that Node.js can strip (no `enum`, no `namespace`).
 *
 * @example
 * Example 1: The config of a workspace
 * ```ts
 * const { config, file } = await loadConfig('/repo');
 * ```
 *
 * @example
 * Example 2: A config file named on the command line
 * ```ts
 * await loadConfig('/repo', 'configs/docs.yaml');
 * ```
 *
 * @param {string} root The workspace root.
 * @param {string} [file] The path of the config file, relative to the current folder.
 * @returns {Promise<ILoadedConfig>} The config, its file and the folder of its paths.
 *
 * @throws {ConfigError} When the file is missing, cannot be read, or breaks the schema.
 *
 * @public
 */
export async function loadConfig(root: string, file?: string): Promise<ILoadedConfig> {
  const path =
    file === undefined
      ? CONFIG_FILES.map((name) => join(resolve(root), name)).find(isThere)
      : resolve(file);
  if (path === undefined) {
    return { config: {}, dir: resolve(root) };
  }
  if (!isThere(path)) {
    throw new ConfigError(path, ['The file does not exist.']);
  }
  const value = (await readConfigFile(path)) ?? {};
  const problems = configProblems(value);
  if (problems.length > 0) {
    throw new ConfigError(path, problems);
  }
  return { config: value as ITsdocuratorConfig, file: path, dir: dirname(path) };
}

/**
 * @summary Resolves a path of a config against the folder of the config file.
 * @param {ILoadedConfig} loaded The loaded config.
 * @param {string} path The path, relative or absolute.
 * @returns {string} The absolute path.
 * @public
 */
export function configPath(loaded: ILoadedConfig, path: string): string {
  return isAbsolute(path) ? path : resolve(loaded.dir, path);
}
