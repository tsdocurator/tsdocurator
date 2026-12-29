/**
 * @fileoverview
 * @summary The standard tag definitions and the tag registry.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { ITagDefinition } from '../doctree.types.ts';
import { STANDARD_TAGS } from './tags.const.ts';

/**
 * @summary The lookup table of tag definitions that the parser uses.
 *
 * @description
 * The registry maps tag names to {@linkcode ITagDefinition} values. Lookups ignore case, as in
 * TSDoc. {@linkcode TagRegistry.define} adds a definition or replaces the definition of the same
 * name. So a `tsdoc.json` file or a tag plugin can add tags or change a standard tag.
 * {@linkcode TagRegistry.canonical} follows an alias to its main name.
 *
 * Make one registry for each configuration and give it to each call of the parser.
 *
 * @example
 * Example 1: The standard tags
 * ```ts
 * const registry = new TagRegistry();
 * registry.get('param')?.syntax; // 'parameter'
 * registry.canonical('return');  // 'returns'
 * ```
 *
 * @example
 * Example 2: Only the tags of a test
 * ```ts
 * const registry = new TagRegistry([
 *   { name: 'see', syntax: 'reference', placements: ['block'], standards: ['javadoc'] },
 * ]);
 * registry.has('param'); // false
 * ```
 *
 * @public
 */
export class TagRegistry {
  /**
   * @summary The definitions, by their name in lower case.
   * @description
   * The keys are in lower case, so lookups ignore case.
   * @type {Map<string, ITagDefinition>}
   * @private
   */
  readonly #byKey = new Map<string, ITagDefinition>();

  /**
   * @summary Makes a registry with a list of definitions.
   * @param {Iterable<ITagDefinition>} [definitions=STANDARD_TAGS] The first definitions.
   */
  constructor(definitions: Iterable<ITagDefinition> = STANDARD_TAGS) {
    for (const definition of definitions) {
      this.define(definition);
    }
  }

  /**
   * @summary Adds a definition, or replaces the definition of the same name.
   * @description
   * The name of the definition must not start with `@`.
   * @param {ITagDefinition} definition The definition to add.
   * @returns {ITagDefinition | undefined} The replaced definition, or `undefined`.
   */
  define(definition: ITagDefinition): ITagDefinition | undefined {
    const key = definition.name.toLowerCase();
    const previous = this.#byKey.get(key);
    this.#byKey.set(key, definition);
    return previous;
  }

  /**
   * @summary Returns the definition of a name, with no regard to case.
   * @param {string} name The tag name, without `@`.
   * @returns {ITagDefinition | undefined} The definition, or `undefined` for an unknown tag.
   */
  get(name: string): ITagDefinition | undefined {
    return this.#byKey.get(name.toLowerCase());
  }

  /**
   * @summary Tells if the registry has a definition of a name.
   * @param {string} name The tag name, without `@`.
   * @returns {boolean} `true` when the tag is known.
   */
  has(name: string): boolean {
    return this.#byKey.has(name.toLowerCase());
  }

  /**
   * @summary Returns the main name of a tag.
   * @description
   * For an alias, the function returns the name of its main tag. For a known tag, it
   * returns the name as the definition spells it. For an unknown tag, it returns `name`.
   * @param {string} name The tag name, without `@`.
   * @returns {string} The main name.
   */
  canonical(name: string): string {
    const definition = this.get(name);
    if (definition === undefined) {
      return name;
    }
    return definition.canonical === undefined
      ? definition.name
      : (this.get(definition.canonical)?.name ?? definition.canonical);
  }

  /**
   * @summary Returns all definitions, in the order they were added.
   * @returns {ITagDefinition[]} A new array.
   */
  definitions(): ITagDefinition[] {
    return [...this.#byKey.values()];
  }
}
