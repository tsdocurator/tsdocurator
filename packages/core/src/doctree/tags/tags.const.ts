/**
 * @fileoverview
 * @summary The constants of the tags.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

import { TAG_PLACEMENT, TAG_STANDARD, TAG_SYNTAX } from '../doctree.const.ts';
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
export const BOTH: readonly TTagPlacement[] = Object.freeze([
  TAG_PLACEMENT.BLOCK,
  TAG_PLACEMENT.INLINE,
]);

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
  ...group(
    TAG_SYNTAX.TEXT,
    BLOCK,
    [TAG_STANDARD.JAVADOC, TAG_STANDARD.JSDOC],
    ['author', 'since', 'version', 'deprecated'],
  ),
  ...group(
    TAG_SYNTAX.PARAMETER,
    BLOCK,
    [TAG_STANDARD.JAVADOC, TAG_STANDARD.JSDOC, TAG_STANDARD.TSDOC],
    ['param', ['arg', 'param'], ['argument', 'param']],
  ),
  ...group(
    TAG_SYNTAX.TYPED_TEXT,
    BLOCK,
    [TAG_STANDARD.JAVADOC, TAG_STANDARD.JSDOC, TAG_STANDARD.TSDOC],
    ['returns', ['return', 'returns'], 'throws', ['throw', 'throws'], ['exception', 'throws']],
  ),
  ...group(
    TAG_SYNTAX.REFERENCE,
    BLOCK,
    [TAG_STANDARD.JAVADOC, TAG_STANDARD.JSDOC, TAG_STANDARD.TSDOC],
    ['see'],
  ),
  ...group(
    TAG_SYNTAX.TEXT,
    BLOCK,
    [TAG_STANDARD.JAVADOC],
    ['serial', 'serialData', 'serialField', 'provides', 'uses'],
  ),
  ...group(TAG_SYNTAX.MODIFIER, BLOCK, [TAG_STANDARD.JAVADOC], ['hidden']),
  // Javadoc inline tags. `summary` and `inheritDoc` can also stand as block tags.
  ...group(
    TAG_SYNTAX.REFERENCE,
    INLINE,
    [TAG_STANDARD.JAVADOC, TAG_STANDARD.JSDOC, TAG_STANDARD.TSDOC],
    ['link', 'linkplain', 'linkcode'],
  ),
  ...group(TAG_SYNTAX.REFERENCE, INLINE, [TAG_STANDARD.JAVADOC], ['value']),
  ...group(
    TAG_SYNTAX.REFERENCE,
    BOTH,
    [TAG_STANDARD.JAVADOC, TAG_STANDARD.JSDOC, TAG_STANDARD.TSDOC],
    ['inheritDoc'],
  ),
  ...group(TAG_SYNTAX.CODE, INLINE, [TAG_STANDARD.JAVADOC], ['code', 'literal', 'snippet']),
  ...group(TAG_SYNTAX.TEXT, INLINE, [TAG_STANDARD.JAVADOC], ['index', 'docRoot', 'systemProperty']),
  ...group(TAG_SYNTAX.TEXT, BOTH, [TAG_STANDARD.JAVADOC, TAG_STANDARD.JSDOC], ['summary']),
  // TSDoc tags.
  ...group(
    TAG_SYNTAX.MODIFIER,
    BLOCK,
    [TAG_STANDARD.TSDOC],
    ['alpha', 'beta', 'experimental', 'packageDocumentation', 'sealed', 'eventProperty'],
  ),
  ...group(
    TAG_SYNTAX.MODIFIER,
    BLOCK,
    [TAG_STANDARD.TSDOC, TAG_STANDARD.JSDOC],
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
  ...group(
    TAG_SYNTAX.TEXT,
    BLOCK,
    [TAG_STANDARD.TSDOC],
    ['remarks', 'privateRemarks', 'decorator'],
  ),
  ...group(TAG_SYNTAX.TEXT, INLINE, [TAG_STANDARD.TSDOC], ['label']),
  ...group(TAG_SYNTAX.EXAMPLE, BLOCK, [TAG_STANDARD.TSDOC, TAG_STANDARD.JSDOC], ['example']),
  ...group(
    TAG_SYNTAX.VALUE,
    BLOCK,
    [TAG_STANDARD.TSDOC, TAG_STANDARD.JSDOC],
    ['defaultValue', ['default', 'defaultValue'], 'constant', ['const', 'constant']],
  ),
  ...group(
    TAG_SYNTAX.TYPE_PARAMETER,
    BLOCK,
    [TAG_STANDARD.TSDOC, TAG_STANDARD.JSDOC],
    ['template', ['typeParam', 'template']],
  ),
  // JSDoc tags.
  ...group(TAG_SYNTAX.PARAMETER, BLOCK, [TAG_STANDARD.JSDOC], ['property', ['prop', 'property']]),
  ...group(TAG_SYNTAX.TYPEDEF, BLOCK, [TAG_STANDARD.JSDOC], ['typedef', 'callback']),
  ...group(
    TAG_SYNTAX.TYPED_TEXT,
    BLOCK,
    [TAG_STANDARD.JSDOC],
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
    TAG_SYNTAX.MODIFIER,
    BLOCK,
    [TAG_STANDARD.JSDOC],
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
    TAG_SYNTAX.TEXT,
    BLOCK,
    [TAG_STANDARD.JSDOC],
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
  ...group(TAG_SYNTAX.TEXT, BOTH, [TAG_STANDARD.JSDOC], ['tutorial']),
  // tsdocurator tags.
  ...group(TAG_SYNTAX.REFERENCE, BLOCK, [TAG_STANDARD.TSDOCURATOR], ['canonical']),
  ...group(TAG_SYNTAX.TEXT, BLOCK, [TAG_STANDARD.TSDOCURATOR], ['note']),
]);

/**
 * @summary The values of {@linkcode TTagSyntax}, for checks at run time.
 * @type {readonly TTagSyntax[]}
 */
export const SYNTAXES: readonly TTagSyntax[] = Object.freeze(Object.values(TAG_SYNTAX));

/**
 * @summary The values of {@linkcode TTagStandard}, for checks at run time.
 * @type {readonly TTagStandard[]}
 */
export const STANDARDS: readonly TTagStandard[] = Object.freeze(Object.values(TAG_STANDARD));
