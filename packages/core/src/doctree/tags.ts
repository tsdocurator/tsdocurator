/**
 * @fileoverview
 * @summary The standard tag definitions and the tag registry.
 * @description
 * This file lists the tags that tsdocurator knows with no configuration: the Javadoc tags
 * first (P-030 in `docs/PROPOSALS.md`), then the JSDoc and TSDoc tags that existing code
 * uses, then the tags of tsdocurator. It also holds {@linkcode TagRegistry}, the lookup table
 * that the parser uses.
 *
 * ```text
 *   STANDARD_TAGS --+
 *   tsdoc.json -----+--> TagRegistry --> parser: get('return') --> { canonical: 'returns' }
 *   tag plugins ----+
 * ```
 *
 * Names are matched with no regard to case, as in TSDoc. A later definition of the same
 * name replaces an earlier one, so a plugin can change a standard tag. A `tsdoc.json` file
 * cannot: see {@linkcode createTagRegistry}.
 *
 * @example
 * Make a registry with one more tag
 * ```ts
 * const registry = new TagRegistry();
 * registry.define({ name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] });
 * registry.get('ROUTE')?.name; // 'route'
 * ```
 *
 * @see {@link https://docs.oracle.com/en/java/javase/21/docs/specs/javadoc/doc-comment-spec.html Javadoc tags}
 * @see {@link https://jsdoc.app/ JSDoc tags}
 * @see {@link https://tsdoc.org/ TSDoc tags}
 * @author MathAid
 */

import type { ITagDefinition, TTagPlacement, TTagStandard, TTagSyntax } from './types.ts';

/**
 * @summary Makes a list of tag definitions that share a syntax, placements and standards.
 * @description
 * Each entry of `names` is a name, or a pair of an alias and its main tag.
 * @param {TTagSyntax} syntax The syntax of every tag in the list.
 * @param {readonly TTagPlacement[]} placements Where the tags can stand.
 * @param {readonly TTagStandard[]} standards The standards that define the tags.
 * @param {ReadonlyArray<string | readonly [string, string]>} names The names and aliases.
 * @returns {ITagDefinition[]} One definition for each name.
 */
function group(
  syntax: TTagSyntax,
  placements: readonly TTagPlacement[],
  standards: readonly TTagStandard[],
  names: ReadonlyArray<string | readonly [alias: string, canonical: string]>,
): ITagDefinition[] {
  return names.map((entry) =>
    typeof entry === 'string'
      ? { name: entry, syntax, placements, standards }
      : { name: entry[0], syntax, placements, standards, canonical: entry[1] },
  );
}

/**
 * @summary The placements of a tag that stands only at the start of a line.
 * @type {readonly TTagPlacement[]}
 */
const BLOCK: readonly TTagPlacement[] = ['block'];

/**
 * @summary The placements of a tag that stands only inside text.
 * @type {readonly TTagPlacement[]}
 */
const INLINE: readonly TTagPlacement[] = ['inline'];

/**
 * @summary The placements of a tag that can stand in both places, such as `@inheritDoc`.
 * @type {readonly TTagPlacement[]}
 */
const BOTH: readonly TTagPlacement[] = ['block', 'inline'];

/**
 * @summary The tags that tsdocurator knows with no configuration.
 *
 * @description
 * The list has the Javadoc tags, the JSDoc and TSDoc tags, and the tsdocurator tags. A name
 * that two standards share has one definition with both standards. An alias, such as
 * `@return` for `@returns` or `@arg` for `@param`, names its main tag in `canonical`.
 *
 * A {@linkcode TagRegistry} starts with this list unless its constructor gets another one.
 *
 * @example
 * Example 1: Find the main name of an alias
 * ```ts
 * STANDARD_TAGS.find((tag) => tag.name === 'exception')?.canonical; // 'throws'
 * ```
 *
 * @example
 * Example 2: List the Javadoc inline tags
 * ```ts
 * STANDARD_TAGS.filter((tag) => tag.standards.includes('javadoc') && tag.placements.includes('inline'));
 * ```
 *
 * @type {readonly ITagDefinition[]}
 * @public
 */
export const STANDARD_TAGS: readonly ITagDefinition[] = [
  // Javadoc block tags. Some are also JSDoc or TSDoc tags.
  ...group('text', BLOCK, ['javadoc', 'jsdoc'], ['author', 'since', 'version', 'deprecated']),
  ...group(
    'parameter',
    BLOCK,
    ['javadoc', 'jsdoc', 'tsdoc'],
    ['param', ['arg', 'param'], ['argument', 'param']],
  ),
  ...group(
    'typed-text',
    BLOCK,
    ['javadoc', 'jsdoc', 'tsdoc'],
    ['returns', ['return', 'returns'], 'throws', ['throw', 'throws'], ['exception', 'throws']],
  ),
  ...group('reference', BLOCK, ['javadoc', 'jsdoc', 'tsdoc'], ['see']),
  ...group('text', BLOCK, ['javadoc'], ['serial', 'serialData', 'serialField', 'provides', 'uses']),
  ...group('modifier', BLOCK, ['javadoc'], ['hidden']),
  // Javadoc inline tags. `summary` and `inheritDoc` can also stand as block tags.
  ...group('reference', INLINE, ['javadoc', 'jsdoc', 'tsdoc'], ['link', 'linkplain', 'linkcode']),
  ...group('reference', INLINE, ['javadoc'], ['value']),
  ...group('reference', BOTH, ['javadoc', 'jsdoc', 'tsdoc'], ['inheritDoc']),
  ...group('code', INLINE, ['javadoc'], ['code', 'literal', 'snippet']),
  ...group('text', INLINE, ['javadoc'], ['index', 'docRoot', 'systemProperty']),
  ...group('text', BOTH, ['javadoc', 'jsdoc'], ['summary']),
  // TSDoc tags.
  ...group(
    'modifier',
    BLOCK,
    ['tsdoc'],
    ['alpha', 'beta', 'experimental', 'packageDocumentation', 'sealed', 'eventProperty'],
  ),
  ...group(
    'modifier',
    BLOCK,
    ['tsdoc', 'jsdoc'],
    [
      'internal',
      'public',
      'private',
      'protected',
      'readonly',
      'override',
      'virtual',
      ['abstract', 'virtual'],
    ],
  ),
  ...group('text', BLOCK, ['tsdoc'], ['remarks', 'privateRemarks', 'decorator']),
  ...group('text', INLINE, ['tsdoc'], ['label']),
  ...group('example', BLOCK, ['tsdoc', 'jsdoc'], ['example']),
  ...group(
    'value',
    BLOCK,
    ['tsdoc', 'jsdoc'],
    ['defaultValue', ['default', 'defaultValue'], 'constant', ['const', 'constant']],
  ),
  ...group('type-parameter', BLOCK, ['tsdoc', 'jsdoc'], ['template', ['typeParam', 'template']]),
  // JSDoc tags.
  ...group('parameter', BLOCK, ['jsdoc'], ['property', ['prop', 'property']]),
  ...group('typedef', BLOCK, ['jsdoc'], ['typedef', 'callback']),
  ...group(
    'typed-text',
    BLOCK,
    ['jsdoc'],
    [
      'type',
      'enum',
      'this',
      'implements',
      'satisfies',
      'namespace',
      'member',
      ['var', 'member'],
      'augments',
      ['extends', 'augments'],
      'yields',
      ['yield', 'yields'],
    ],
  ),
  ...group(
    'modifier',
    BLOCK,
    ['jsdoc'],
    [
      'async',
      'generator',
      'global',
      'hideconstructor',
      'ignore',
      'inner',
      'instance',
      'package',
      'static',
    ],
  ),
  ...group(
    'text',
    BLOCK,
    ['jsdoc'],
    [
      'access',
      'alias',
      'borrows',
      'class',
      ['constructor', 'class'],
      'classdesc',
      'constructs',
      'copyright',
      'description',
      ['desc', 'description'],
      'event',
      'exports',
      'external',
      ['host', 'external'],
      'fileoverview',
      ['file', 'fileoverview'],
      ['overview', 'fileoverview'],
      'fires',
      ['emits', 'fires'],
      'function',
      ['func', 'function'],
      ['method', 'function'],
      'import',
      'interface',
      'kind',
      'lends',
      'license',
      'listens',
      'memberof',
      'mixes',
      'mixin',
      'module',
      'name',
      'overload',
      'requires',
      'todo',
      'variation',
    ],
  ),
  ...group('text', BOTH, ['jsdoc'], ['tutorial']),
  // tsdocurator tags.
  ...group('reference', BLOCK, ['tsdocurator'], ['canonical']),
  ...group('text', BLOCK, ['tsdocurator'], ['note']),
];

/**
 * @summary The values of {@linkcode TTagSyntax}, for checks at run time.
 * @type {readonly TTagSyntax[]}
 */
const SYNTAXES: readonly TTagSyntax[] = [
  'modifier',
  'text',
  'parameter',
  'typed-text',
  'type-parameter',
  'typedef',
  'reference',
  'example',
  'value',
  'code',
];

/**
 * @summary The values of {@linkcode TTagStandard}, for checks at run time.
 * @type {readonly TTagStandard[]}
 */
const STANDARDS: readonly TTagStandard[] = ['javadoc', 'jsdoc', 'tsdoc', 'tsdocurator', 'custom'];

/**
 * @summary Finds every problem in a value that should be a tag definition.
 *
 * @description
 * The function checks that `name` is a tag name with no `@`, that `syntax` is a
 * {@linkcode TTagSyntax}, that `placements` lists `block` or `inline` or both, that
 * `standards` lists known standards, and that `canonical`, when it is there, is a name.
 * It returns one message for each problem, or an empty array. It does not throw.
 *
 * The plugin checks call this function for each definition of a `tag` hook.
 *
 * @example
 * Example 1: A valid definition
 * ```ts
 * validateTagDefinition({ name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] }); // []
 * ```
 *
 * @example
 * Example 2: A name with "@"
 * ```ts
 * validateTagDefinition({ name: '@route', syntax: 'text', placements: ['block'], standards: [] });
 * // ['The tag name "@route" is not valid. Write it with no "@", for example "route".']
 * ```
 *
 * @param {unknown} value The value to examine.
 * @returns {string[]} The problems. Empty when `value` is valid.
 *
 * @public
 */
export function validateTagDefinition(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return ['The tag definition is not an object.'];
  }
  const { name, syntax, placements, standards, canonical } = value as Record<string, unknown>;
  const problems: string[] = [];
  const validName = (text: unknown): boolean =>
    typeof text === 'string' && /^[A-Za-z][\w-]*$/.test(text);
  if (!validName(name)) {
    problems.push(
      `The tag name ${JSON.stringify(name)} is not valid. Write it with no "@", for example "route".`,
    );
  }
  if (!SYNTAXES.includes(syntax as TTagSyntax)) {
    problems.push(
      `The syntax ${JSON.stringify(syntax)} is not known. Use one of: ${SYNTAXES.join(', ')}.`,
    );
  }
  if (
    !Array.isArray(placements) ||
    placements.length === 0 ||
    !placements.every((placement) => placement === 'block' || placement === 'inline')
  ) {
    problems.push('"placements" must list "block", "inline" or both.');
  }
  if (
    !Array.isArray(standards) ||
    !standards.every((standard) => STANDARDS.includes(standard as TTagStandard))
  ) {
    problems.push(`"standards" must list only: ${STANDARDS.join(', ')}.`);
  }
  if (canonical !== undefined && !validName(canonical)) {
    problems.push(`The main tag ${JSON.stringify(canonical)} is not a valid tag name.`);
  }
  return problems;
}

/**
 * @summary The lookup table of tag definitions that the parser uses.
 *
 * @description
 * The registry maps tag names to {@linkcode ITagDefinition} values. Lookups ignore case, as
 * in TSDoc. {@linkcode TagRegistry.define} adds a definition or replaces the definition of
 * the same name, so a `tsdoc.json` file or a tag plugin can add tags or change a standard
 * tag. {@linkcode TagRegistry.canonical} follows an alias to its main name.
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
   * @description The keys are in lower case, so lookups ignore case.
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
   * @description The name of the definition must not start with `@`.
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
