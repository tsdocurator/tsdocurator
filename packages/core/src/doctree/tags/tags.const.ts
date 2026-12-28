/**
 * @fileoverview
 * @summary The constants of the tags.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import type { ITagDefinition, TTagPlacement, TTagStandard, TTagSyntax } from '../doctree.types.ts';

/**
 * @summary Makes a list of tag definitions that share a syntax, placements and standards.
 * @description
 * Each entry of `names` is a name, or a pair of an alias and its main tag.
 * @param {TTagSyntax} syntax The syntax of every tag in the list.
 * @param {readonly TTagPlacement[]} placements Where the tags can stand.
 * @param {readonly TTagStandard[]} standards The standards that define the tags.
 * @param {ReadonlyArray<string | readonly [string, string]>} names The names and aliases.
 * @returns {ITagDefinition[]} One frozen definition for each name.
 */
function group(
  syntax: TTagSyntax,
  placements: readonly TTagPlacement[],
  standards: readonly TTagStandard[],
  names: ReadonlyArray<string | readonly [alias: string, canonical: string]>,
): ITagDefinition[] {
  const known = Object.freeze([...standards]);
  return names.map((entry) =>
    Object.freeze(
      typeof entry === 'string'
        ? { name: entry, syntax, placements, standards: known }
        : { name: entry[0], syntax, placements, standards: known, canonical: entry[1] },
    ),
  );
}

/**
 * @summary The placements of a tag that stands only at the start of a line.
 * @type {readonly TTagPlacement[]}
 */
export const BLOCK: readonly TTagPlacement[] = Object.freeze(['block']);

/**
 * @summary The placements of a tag that stands only inside text.
 * @type {readonly TTagPlacement[]}
 */
export const INLINE: readonly TTagPlacement[] = Object.freeze(['inline']);

/**
 * @summary The placements of a tag that can stand in both places, such as `@inheritDoc`.
 * @type {readonly TTagPlacement[]}
 */
export const BOTH: readonly TTagPlacement[] = Object.freeze(['block', 'inline']);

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
export const STANDARD_TAGS: readonly ITagDefinition[] = Object.freeze([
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
]);

/**
 * @summary The values of {@linkcode TTagSyntax}, for checks at run time.
 * @type {readonly TTagSyntax[]}
 */
export const SYNTAXES: readonly TTagSyntax[] = Object.freeze([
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
]);

/**
 * @summary The values of {@linkcode TTagStandard}, for checks at run time.
 * @type {readonly TTagStandard[]}
 */
export const STANDARDS: readonly TTagStandard[] = Object.freeze([
  'javadoc',
  'jsdoc',
  'tsdoc',
  'tsdocurator',
  'custom',
]);
