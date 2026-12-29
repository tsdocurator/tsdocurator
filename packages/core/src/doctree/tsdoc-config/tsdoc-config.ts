/**
 * @fileoverview
 * @summary Reads the tag definitions of a `tsdoc.json` file and makes a tag registry.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { isRecord } from '../../core.schema.ts';
import { TAG_STANDARD } from '../doctree.const.ts';
import type { ITagDefinition } from '../doctree.types.ts';
import { STANDARD_TAGS, TagRegistry } from '../tags/index.ts';
import { KINDS } from './tsdoc-config.const.ts';
import type {
  ICreateRegistryOptions,
  ITsdocConfig,
  TTsdocConfigLoader,
} from './tsdoc-config.types.ts';

/**
 * @summary Reads the tag definitions of a `tsdoc.json` file and of the files it extends.
 *
 * @description
 * The function reads `tagDefinitions` (each with a `tagName` such as `@route` and a
 * `syntaxKind` of `block`, `inline` or `modifier`), `extends` and `noStandardTags`. It
 * reads the files of `extends` first, with `load`, so the file's own definitions replace
 * theirs. It skips a file that it already read, so a cycle does not loop. It does not
 * throw: each problem becomes a message in `problems`.
 *
 * @example
 * Example 1: One file
 * ```ts
 * readTsdocConfig({ tagDefinitions: [{ tagName: '@route', syntaxKind: 'block' }] }).definitions;
 * // [{ name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] }]
 * ```
 *
 * @example
 * Example 2: A file that extends another
 * ```ts
 * readTsdocConfig({ extends: ['./base.json'] }, (path) => JSON.parse(readFileSync(path, 'utf8')));
 * ```
 *
 * @param {unknown} config The parsed JSON of the file.
 * @param {TTsdocConfigLoader} [load] Reads a file that `extends` names. Without it, an
 * `extends` entry is a problem.
 * @returns {ITsdocConfig} The definitions, the `noStandardTags` flag and the problems.
 *
 * @public
 */
export function readTsdocConfig(config: unknown, load?: TTsdocConfigLoader): ITsdocConfig {
  const definitions: ITagDefinition[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  let noStandardTags = false;

  const visit = (value: unknown, label: string): void => {
    if (!isRecord(value)) {
      problems.push(`The content of ${label} is not a JSON object.`);
      return;
    }
    const parents = value['extends'];
    if (parents !== undefined) {
      if (!Array.isArray(parents)) {
        problems.push(`"extends" in ${label} is not an array.`);
      } else {
        for (const parent of parents) {
          if (typeof parent !== 'string') {
            problems.push(`An "extends" entry in ${label} is not a string.`);
          } else if (seen.has(parent)) {
            continue;
          } else if (load === undefined) {
            problems.push(`"extends" in ${label} names "${parent}", but no loader was given.`);
          } else {
            seen.add(parent);
            try {
              visit(load(parent), `"${parent}"`);
            } catch (error) {
              problems.push(`"${parent}" cannot be read: ${(error as Error).message}`);
            }
          }
        }
      }
    }
    if (value['noStandardTags'] === true) {
      noStandardTags = true;
    }
    const tags = value['tagDefinitions'] ?? [];
    if (!Array.isArray(tags)) {
      problems.push(`"tagDefinitions" in ${label} is not an array.`);
      return;
    }
    for (const tag of tags) {
      const name = isRecord(tag) ? tag['tagName'] : undefined;
      const kind = isRecord(tag) ? tag['syntaxKind'] : undefined;
      if (typeof name !== 'string' || !/^@[A-Za-z][\w-]*$/.test(name)) {
        problems.push(`A tag in ${label} has no valid "tagName", such as "@route".`);
        continue;
      }
      // An own-property check, so a kind such as 'constructor' does not find a member of Object.
      const shape =
        typeof kind === 'string' && Object.hasOwn(KINDS, kind) ? KINDS[kind] : undefined;
      if (shape === undefined) {
        problems.push(
          `The tag "${name}" in ${label} has no valid "syntaxKind" (block, inline or modifier).`,
        );
        continue;
      }
      definitions.push({ name: name.slice(1), ...shape, standards: [TAG_STANDARD.CUSTOM] });
    }
  };

  visit(config, 'the tsdoc.json file');
  return { definitions, noStandardTags, problems };
}

/**
 * @summary Makes the tag registry of a project: standard tags, `tsdoc.json` tags and plugin tags.
 *
 * @description
 * The registry starts with {@linkcode STANDARD_TAGS}, unless the `tsdoc.json` file sets
 * `noStandardTags`. Then it adds the `tsdoc.json` definitions, then the definitions of the `tag`
 * hook of each plugin. The definition of a plugin replaces an earlier one with the same name. A
 * `tsdoc.json` definition of a standard tag does not. TSDoc needs these definitions, but its three
 * kinds do not say that a tag has a name, a type or a link.
 *
 * tsdocurator calls this function once for each build and gives the registry to each call of
 * the parser.
 *
 * @example
 * Example 1: Standard tags and one plugin
 * ```ts
 * const registry = createTagRegistry({ plugins: [openapiPlugin] });
 * registry.has('openapi'); // true when the plugin defines it
 * ```
 *
 * @example
 * Example 2: Only the tags of a tsdoc.json file
 * ```ts
 * const tsdoc = readTsdocConfig({ noStandardTags: true, tagDefinitions: [{ tagName: '@a', syntaxKind: 'modifier' }] });
 * createTagRegistry({ tsdoc }).definitions().length; // 1
 * ```
 *
 * @param {ICreateRegistryOptions} [options={}] The `tsdoc.json` tags and the plugins.
 * @returns {TagRegistry} A new registry.
 *
 * @public
 */
export function createTagRegistry(options: ICreateRegistryOptions = {}): TagRegistry {
  const standard = new TagRegistry();
  const registry = new TagRegistry(options.tsdoc?.noStandardTags === true ? [] : STANDARD_TAGS);
  for (const definition of options.tsdoc?.definitions ?? []) {
    // TSDoc needs a definition for tags such as `@template` and `@linkcode`, and it can only say
    // "block", "inline" or "modifier". The own definition of such a tag knows more, so it stays.
    registry.define(standard.get(definition.name) ?? definition);
  }
  for (const plugin of options.plugins ?? []) {
    for (const definition of plugin.hooks.tag?.definitions ?? []) {
      registry.define(definition);
    }
  }
  return registry;
}
