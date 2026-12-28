/**
 * @fileoverview
 * @summary Reads the tag definitions of a `tsdoc.json` file and makes a tag registry.
 * @description
 * A project can define its own tags in a `tsdoc.json` file, the format of the TSDoc
 * project. This file turns that format into {@linkcode ITagDefinition} values, and
 * {@linkcode createTagRegistry} joins them with the standard tags and the tags of plugins.
 *
 * ```text
 *   STANDARD_TAGS (unless noStandardTags) --> tsdoc.json tags --> plugin tags --> TagRegistry
 *                                                (extends first)     (in plugin order)
 * ```
 *
 * A later definition replaces an earlier one with the same name. The core has no file
 * access, so the caller gives a `load` function that reads the files that `extends` names.
 *
 * @example
 * Make a registry from a tsdoc.json file
 * ```ts
 * const config = JSON.parse(readFileSync('tsdoc.json', 'utf8'));
 * const tsdoc = readTsdocConfig(config, (path) => JSON.parse(readFileSync(path, 'utf8')));
 * const registry = createTagRegistry({ tsdoc });
 * ```
 *
 * @see {@link https://tsdoc.org/pages/packages/tsdoc-config/ The tsdoc.json format}
 * @author MathAid
 */

export { createTagRegistry, readTsdocConfig } from './tsdoc-config.ts';
export type {
  ICreateRegistryOptions,
  ITsdocConfig,
  TTsdocConfigLoader,
} from './tsdoc-config.types.ts';
